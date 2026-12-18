import type { FplBootstrapStatic, FplEvent } from '@simplyfpl/types';

import type { CohortTier } from './aggregate';
import { readAggregate, resumeCohortFetch, TIER_CONFIGS, type FetchTierEnv } from './fetch-tier';
import { flushToSupabase, servedSnapshotKey, writeServedSnapshot, type FlushEnv } from './flush';

type CohortMode = 'live' | 'idle' | 'off';

export interface CohortEnv extends FetchTierEnv, FlushEnv {}

function pickCronMode(now: Date, events: FplEvent[]): CohortMode {
  const current = events.find((e) => e.is_current);
  if (!current) return 'off';
  if (current.finished) return 'idle';

  const deadline = new Date(current.deadline_time).getTime();
  const fortyEightHoursLater = deadline + 48 * 60 * 60 * 1000;
  if (now.getTime() < deadline) return 'idle';
  if (now.getTime() < fortyEightHoursLater) return 'live';
  return 'idle';
}

async function fetchBootstrap(env: FetchTierEnv): Promise<FplBootstrapStatic | null> {
  const cached = await env.FPL_CACHE.get('fpl:/bootstrap-static/', 'text');
  if (!cached) return null;
  try {
    return JSON.parse(cached) as FplBootstrapStatic;
  } catch {
    return null;
  }
}

function tiersForMode(mode: CohortMode): CohortTier[] {
  if (mode === 'off') return [];
  if (mode === 'live') return ['legendary', 'top_10k', 'overall'];
  return ['legendary', 'top_10k', 'top_100k'];
}

const ALL_TIERS: CohortTier[] = ['legendary', 'top_10k', 'top_100k', 'overall'];

/**
 * A tier flushes only on ticks that fetch entries. Once its pass is complete it
 * fetches nothing, so if its served snapshot has expired, rebuild it from the
 * stored aggregate.
 */
async function restoreMissingSnapshots(env: CohortEnv, gw: number): Promise<void> {
  for (const tier of ALL_TIERS) {
    if ((await env.FPL_CACHE.get(servedSnapshotKey(gw, tier), 'text')) !== null) continue;
    const agg = await readAggregate(env, gw, tier);
    if (agg.entriesSeen === 0) continue;
    await writeServedSnapshot(env, { gw, tier, agg });
  }
}

export async function runScheduled(
  scheduledTime: number,
  env: CohortEnv,
  _ctx: ExecutionContext
): Promise<void> {
  const bootstrap = await fetchBootstrap(env);
  if (!bootstrap) return;

  const mode = pickCronMode(new Date(scheduledTime), bootstrap.events);
  if (mode === 'off') return;

  const currentEvent = bootstrap.events.find((e) => e.is_current);
  if (!currentEvent) return;
  const gw = currentEvent.id;

  for (const tierSlug of tiersForMode(mode)) {
    const tierConfig = TIER_CONFIGS[tierSlug];
    const result = await resumeCohortFetch(env, gw, tierConfig);
    if (result.paused) break;

    if (result.fetched > 0) {
      const agg = await readAggregate(env, gw, tierSlug);
      await flushToSupabase(env, { gw, tier: tierSlug, agg, isComplete: result.done });
    }
  }
  await restoreMissingSnapshots(env, gw);
}
