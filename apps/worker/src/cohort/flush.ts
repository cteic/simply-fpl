import {
  aggregateToPayload,
  payloadToPlayerStatRows,
  type CohortTier,
  type PartialAggregate,
} from './aggregate';

export interface FlushEnv {
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE?: string;
  FPL_CACHE: KVNamespace;
}

type RestHeaders = Record<string, string>;

function buildHeaders(env: FlushEnv, preferOnConflict?: string): RestHeaders | null {
  const key = env.SUPABASE_SERVICE_ROLE;
  if (!key) return null;
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
    Prefer: preferOnConflict ?? 'return=minimal',
  };
}

export interface FlushOptions {
  gw: number;
  tier: CohortTier;
  agg: PartialAggregate;
  isComplete: boolean;
}

/**
 * The served snapshot outlives the gap between two deadlines, so a tier that
 * finished its pass early in the week still serves on the last day.
 */
const SNAPSHOT_TTL_SECONDS = 8 * 24 * 60 * 60;

export function servedSnapshotKey(gw: number, tier: CohortTier): string {
  return `cohort:snapshot:${gw}:${tier}`;
}

/** Writes the KV snapshot /cohorts/gw{N}/aggregates.json serves. */
export async function writeServedSnapshot(
  env: Pick<FlushEnv, 'FPL_CACHE'>,
  { gw, tier, agg }: Pick<FlushOptions, 'gw' | 'tier' | 'agg'>
): Promise<void> {
  await env.FPL_CACHE.put(servedSnapshotKey(gw, tier), JSON.stringify(aggregateToPayload(agg)), {
    expirationTtl: SNAPSHOT_TTL_SECONDS,
  });
}

/**
 * Serves the snapshot from KV first, then archives it to Supabase. The card
 * reads KV only, so a missing Supabase secret or a failed insert no longer
 * leaves it empty.
 */
export async function flushToSupabase(
  env: FlushEnv,
  { gw, tier, agg, isComplete }: FlushOptions
): Promise<{ ok: boolean; reason?: string }> {
  await writeServedSnapshot(env, { gw, tier, agg });
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE) {
    return { ok: false, reason: 'supabase-credentials-missing' };
  }

  const payload = aggregateToPayload(agg);
  const rows = payloadToPlayerStatRows(payload, gw, tier);

  const snapshotHeaders = buildHeaders(env);
  if (!snapshotHeaders) return { ok: false, reason: 'supabase-credentials-missing' };
  const snapshotRes = await fetch(`${env.SUPABASE_URL}/rest/v1/cohort_snapshots`, {
    method: 'POST',
    headers: snapshotHeaders,
    body: JSON.stringify({
      gw,
      cohort_tier: tier,
      entries_sampled: payload.entries_sampled,
      is_complete: isComplete,
      payload,
    }),
  });
  if (!snapshotRes.ok) {
    return { ok: false, reason: `snapshot-insert-${snapshotRes.status}` };
  }

  if (rows.length > 0) {
    const upsertHeaders = buildHeaders(env, 'resolution=merge-duplicates,return=minimal');
    if (!upsertHeaders) return { ok: false, reason: 'supabase-credentials-missing' };
    const statsRes = await fetch(
      `${env.SUPABASE_URL}/rest/v1/cohort_player_stats?on_conflict=gw,cohort_tier,player_id`,
      {
        method: 'POST',
        headers: upsertHeaders,
        body: JSON.stringify(rows),
      }
    );
    if (!statsRes.ok) {
      return { ok: false, reason: `stats-upsert-${statsRes.status}` };
    }
  }

  return { ok: true };
}
