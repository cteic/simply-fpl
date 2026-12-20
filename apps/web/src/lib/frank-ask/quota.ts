import { NextResponse } from 'next/server';

import { quotaWindowStart, resolveFrankAccess } from '@simplyfpl/features/frank';
import { resolveTier } from '@simplyfpl/features/subscriptions/entitlement';

import type { BudgetOutcome, BudgetStore } from '@/lib/frank-budget';
import { FRANK_RESERVE_TOKENS, reserveDailyTokens } from '@/lib/frank-budget';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { getSupabaseServerClient } from '@/lib/supabase-server';

import { FRANK_DAILY_SPEND_CAP } from './config';

export type AdminClient = ReturnType<typeof getSupabaseAdminClient>;
type FrankAccess = ReturnType<typeof resolveFrankAccess>;

export interface Asker {
  userId: string;
  fplEntryId: number | null | undefined;
  tier: ReturnType<typeof resolveTier>;
  access: FrankAccess;
  quota: NonNullable<FrankAccess['quota']>;
  windowStart: Date;
  admin: AdminClient;
}

/** An asker whose usage in the current quota window is known. */
export interface CountedAsker extends Asker {
  used: number;
}

export function quotaReachedBody(asker: Asker, usedSoFar: number) {
  return {
    error: asker.quota.period === 'week' ? 'Weekly quota reached' : 'Monthly quota reached',
    used: usedSoFar,
    limit: asker.quota.hard,
    period: asker.quota.period,
    upgradeTo: asker.access.upgradeTo,
  };
}

export async function loadAsker(freeTierEnabled: boolean): Promise<Asker | Response> {
  const supabase = await getSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthenticated' }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('tier, fpl_entry_id')
    .eq('id', user.id)
    .maybeSingle();

  const tier = resolveTier({ tier: profile?.tier ?? null });
  const access = resolveFrankAccess(tier, { freeTierEnabled });
  const quota = access.quota;

  if (!access.canAskOnDemand || quota === null) {
    return NextResponse.json(
      { error: 'Ultimate tier required', tier, upgradeTo: access.upgradeTo },
      { status: 402 }
    );
  }

  return {
    userId: user.id,
    fplEntryId: profile?.fpl_entry_id,
    tier,
    access,
    quota,
    // A tier's allowance is counted over its own window: a week for free users,
    // a month for paying ones.
    windowStart: quotaWindowStart(quota.period),
    admin: getSupabaseAdminClient(),
  };
}

async function countWindowQueries(asker: Asker): Promise<number | null> {
  const { count } = await asker.admin
    .from('frank_queries')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', asker.userId)
    .gte('created_at', asker.windowStart.toISOString());
  return count;
}

export async function countUsage(asker: Asker): Promise<CountedAsker | Response> {
  const monthlyCount = await countWindowQueries(asker);
  const used = monthlyCount ?? 0;

  if (used >= asker.quota.hard) {
    return NextResponse.json(quotaReachedBody(asker, used), { status: 429 });
  }
  return { ...asker, used };
}

export interface QuotaReservation {
  reservationId: string;
  usedWithReservation: number;
}

export async function reserveQuotaRow(
  asker: CountedAsker,
  question: string
): Promise<QuotaReservation | Response> {
  const { data: reservation, error: reservationError } = await asker.admin
    .from('frank_queries')
    .insert({ user_id: asker.userId, question })
    .select('id')
    .single();

  if (reservationError || !reservation) {
    return NextResponse.json({ error: 'Quota reservation failed' }, { status: 500 });
  }

  const reservedCount = await countWindowQueries(asker);

  const usedWithReservation = reservedCount ?? asker.used + 1;

  if (usedWithReservation > asker.quota.hard) {
    await asker.admin.from('frank_queries').delete().eq('id', reservation.id);
    return NextResponse.json(quotaReachedBody(asker, usedWithReservation - 1), { status: 429 });
  }

  return { reservationId: reservation.id, usedWithReservation };
}

/**
 * The pre-migration budget check: sum today's recorded tokens and compare.
 *
 * Not atomic, and it scans a growing table, which is why it is no longer the
 * primary check. Kept only as the fallback for when frank_reserve_tokens cannot
 * be reached, so that case is no worse than before.
 */
async function legacyBudgetExceeded(client: AdminClient, cap: number): Promise<boolean> {
  try {
    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);
    const { data: todayRows } = await client
      .from('frank_queries')
      .select('tokens_in, tokens_out')
      .gte('created_at', startOfDay.toISOString());
    const todayTokens = (todayRows ?? []).reduce(
      (sum: number, row: { tokens_in?: number | null; tokens_out?: number | null }) =>
        sum + (row.tokens_in ?? 0) + (row.tokens_out ?? 0),
      0
    );
    return todayTokens >= cap;
  } catch {
    return false;
  }
}

// Hold tokens out of today's budget before the model is called. This is one
// statement in Postgres, so two requests arriving together cannot both read
// the pre-spend total and both proceed, which the old sum-then-decide check
// allowed.
export function createBudgetStore(admin: AdminClient): BudgetStore {
  return {
    reserve: (tokens, cap) => admin.rpc('frank_reserve_tokens', { p_tokens: tokens, p_cap: cap }),
    settle: (delta) => admin.rpc('frank_settle_tokens', { p_delta: delta }),
  };
}

export async function reserveBudget(
  budgetStore: BudgetStore,
  admin: AdminClient
): Promise<BudgetOutcome> {
  const budget = await reserveDailyTokens(budgetStore, FRANK_RESERVE_TOKENS, FRANK_DAILY_SPEND_CAP);
  if (budget === 'unavailable') {
    // The budget function is not deployed yet, or errored. Fall back to the old
    // check rather than run with no cap, or take Frank down over a migration.
    return (await legacyBudgetExceeded(admin, FRANK_DAILY_SPEND_CAP)) ? 'over-cap' : 'unavailable';
  }
  return budget;
}
