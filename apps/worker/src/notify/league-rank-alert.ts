import type { FplBootstrapStatic, FplLeague, FplLeagueStanding } from '@simplyfpl/types';

import type { Env } from '../index';
import { buildDeepLink } from './deep-links';
import { dispatchNotification } from './dispatch';

const RANK_STORE_TTL_S = 86400 * 7;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface AlertSubRow {
  user_id: string;
  league_id: number;
  top_n: number | null;
  swing_n: number | null;
}

interface StoredLeagueRank {
  rank: number;
  notifiedTopN: boolean;
}

function isBootstrap(v: unknown): v is FplBootstrapStatic {
  return !!v && typeof v === 'object' && Array.isArray((v as FplBootstrapStatic).events);
}

function isFplLeague(v: unknown): v is FplLeague {
  return !!v && typeof v === 'object' && !!(v as FplLeague).league && !!(v as FplLeague).standings;
}

function isStoredRank(v: unknown): v is StoredLeagueRank {
  return !!v && typeof v === 'object' && typeof (v as StoredLeagueRank).rank === 'number';
}

async function readKvJson<T>(
  cache: KVNamespace,
  key: string,
  guard: (v: unknown) => v is T
): Promise<T | null> {
  const raw = await cache.get(key, 'text');
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return guard(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** PostgREST returns at most 1,000 rows a request, so every list is read in pages. */
const PAGE_SIZE = 1000;
/** Stops one run at 20,000 rows a list, inside the worker's subrequest budget. */
const MAX_PAGES = 20;
/** User ids sent in one "in" filter, which keeps the request URL short. */
const USER_ID_CHUNK = 100;

interface ProProfileRow {
  id: string;
  fpl_entry_id: number;
}

function isAlertSubRow(v: unknown): v is AlertSubRow {
  if (!v || typeof v !== 'object') return false;
  return (
    typeof Reflect.get(v, 'user_id') === 'string' && typeof Reflect.get(v, 'league_id') === 'number'
  );
}

function isProProfileRow(v: unknown): v is ProProfileRow {
  if (!v || typeof v !== 'object') return false;
  return (
    typeof Reflect.get(v, 'id') === 'string' && typeof Reflect.get(v, 'fpl_entry_id') === 'number'
  );
}

async function fetchPagedRows<T>(
  env: Env,
  query: string,
  guard: (v: unknown) => v is T
): Promise<T[]> {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE) return [];

  const headers = {
    apikey: env.SUPABASE_SERVICE_ROLE,
    Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE}`,
  };

  const rows: T[] = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const res = await fetch(
      `${env.SUPABASE_URL}/rest/v1/${query}&limit=${PAGE_SIZE}&offset=${page * PAGE_SIZE}`,
      { headers }
    );
    if (!res.ok) break;
    const body: unknown = await res.json();
    if (!Array.isArray(body)) break;
    rows.push(...body.filter(guard));
    if (body.length < PAGE_SIZE) break;
  }
  return rows;
}

/** The FPL entry of every Pro and Ultimate user who has linked one, by user id. */
async function fetchProEntryIds(env: Env): Promise<Map<string, number>> {
  const profiles = await fetchPagedRows(
    env,
    'profiles?select=id,fpl_entry_id&tier=in.(pro,ultimate)&fpl_entry_id=not.is.null&order=id',
    isProProfileRow
  );
  const result = new Map<string, number>();
  for (const p of profiles) {
    if (UUID_RE.test(p.id)) result.set(p.id, p.fpl_entry_id);
  }
  return result;
}

/** Alert subscriptions for the given users only, so a row owned by anyone else is never read. */
async function fetchAlertSubs(env: Env, userIds: string[]): Promise<AlertSubRow[]> {
  const subs: AlertSubRow[] = [];
  for (let start = 0; start < userIds.length; start += USER_ID_CHUNK) {
    const ids = userIds.slice(start, start + USER_ID_CHUNK).join(',');
    const rows = await fetchPagedRows(
      env,
      `league_rank_alert_subs?select=user_id,league_id,top_n,swing_n&user_id=in.(${ids})&order=id`,
      isAlertSubRow
    );
    subs.push(...rows);
  }
  return subs;
}

async function fetchUserQuietHours(
  env: Env,
  userId: string
): Promise<{ start: number | null; end: number | null }> {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE) return { start: null, end: null };

  const headers = {
    apikey: env.SUPABASE_SERVICE_ROLE,
    Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE}`,
  };

  const res = await fetch(
    `${env.SUPABASE_URL}/rest/v1/notification_prefs?select=quiet_hours_start,quiet_hours_end&user_id=eq.${userId}`,
    { headers }
  );
  if (!res.ok) return { start: null, end: null };

  const rows: { quiet_hours_start: number | null; quiet_hours_end: number | null }[] =
    await res.json();
  const row = rows[0];
  return { start: row?.quiet_hours_start ?? null, end: row?.quiet_hours_end ?? null };
}

function isInQuietHours(utcHour: number, start: number | null, end: number | null): boolean {
  if (start === null || end === null) return false;
  if (start <= end) return utcHour >= start && utcHour < end;
  return utcHour >= start || utcHour < end;
}

interface LeagueRankAlertResult {
  shouldAlert: boolean;
  reason: string;
  notifiedTopN: boolean;
}

function evaluateTopN(
  topN: number | null,
  currentRank: number,
  wasInTopN: boolean
): LeagueRankAlertResult | null {
  if (topN === null) return null;
  const isNowInTopN = currentRank <= topN;
  if (isNowInTopN && !wasInTopN) {
    return { shouldAlert: true, reason: `entered top ${topN}`, notifiedTopN: true };
  }
  if (!isNowInTopN && wasInTopN) {
    return { shouldAlert: true, reason: `left top ${topN}`, notifiedTopN: false };
  }
  return null;
}

function evaluateSwing(
  swingN: number | null,
  currentRank: number,
  stored: StoredLeagueRank
): LeagueRankAlertResult | null {
  if (swingN === null) return null;
  const prevRank = stored.rank;
  const swing = Math.abs(currentRank - prevRank);
  if (swing >= swingN) {
    const direction = currentRank < prevRank ? 'up' : 'down';
    return {
      shouldAlert: true,
      reason: `rank moved ${swing} places ${direction}`,
      notifiedTopN: stored.notifiedTopN,
    };
  }
  return null;
}

export function evaluateLeagueRankAlert(
  sub: Pick<AlertSubRow, 'top_n' | 'swing_n'>,
  currentRank: number,
  stored: StoredLeagueRank | null
): LeagueRankAlertResult {
  if (!stored) {
    if (sub.top_n !== null && currentRank <= sub.top_n) {
      return {
        shouldAlert: true,
        reason: `entered top ${sub.top_n}`,
        notifiedTopN: true,
      };
    }
    return { shouldAlert: false, reason: 'first tick baseline', notifiedTopN: false };
  }

  const wasInTopN = stored.notifiedTopN;

  return (
    evaluateTopN(sub.top_n, currentRank, wasInTopN) ??
    evaluateSwing(sub.swing_n, currentRank, stored) ?? {
      shouldAlert: false,
      reason: 'no threshold met',
      notifiedTopN: wasInTopN,
    }
  );
}

function findStanding(standings: FplLeagueStanding[], entryId: number): FplLeagueStanding | null {
  return standings.find((s) => s.entry === entryId) ?? null;
}

async function loadLeagueStandings(
  env: Env,
  subs: AlertSubRow[]
): Promise<Map<number, FplLeague | null>> {
  const uniqueLeagueIds = [...new Set(subs.map((s) => s.league_id))];
  const leagueStandingsCache = new Map<number, FplLeague | null>();

  for (const leagueId of uniqueLeagueIds) {
    const key = `fpl:/leagues-classic/${leagueId}/standings/`;
    const data = await readKvJson(env.FPL_CACHE, key, isFplLeague);
    leagueStandingsCache.set(leagueId, data);
  }
  return leagueStandingsCache;
}

function buildRankBody(reason: string, currentRank: number, leagueName: string): string {
  if (reason.startsWith('entered')) {
    return `You're now rank ${currentRank} in ${leagueName}.`;
  }
  if (reason.startsWith('left')) {
    return `You've dropped to rank ${currentRank} in ${leagueName}.`;
  }
  return `${reason} in ${leagueName}. Now rank ${currentRank}.`;
}

interface RankAlertRun {
  eventId: number;
  entryIdByUser: Map<string, number>;
  leagueStandingsCache: Map<number, FplLeague | null>;
  nowUtcHour: number;
}

interface ResolvedSub {
  entryId: number;
  leagueData: FplLeague;
  standing: FplLeagueStanding;
}

function resolveSub(sub: AlertSubRow, run: RankAlertRun): ResolvedSub | null {
  if (!UUID_RE.test(sub.user_id)) return null;

  const entryId = run.entryIdByUser.get(sub.user_id);
  if (entryId === undefined) return null;

  const leagueData = run.leagueStandingsCache.get(sub.league_id);
  if (!leagueData) return null;

  const standing = findStanding(leagueData.standings.results, entryId);
  if (!standing) return null;
  return { entryId, leagueData, standing };
}

async function checkSubRank(env: Env, sub: AlertSubRow, run: RankAlertRun): Promise<void> {
  const resolved = resolveSub(sub, run);
  if (!resolved) return;
  const { entryId, leagueData, standing } = resolved;

  const currentRank = standing.rank;
  const rankKey = `notify:lrank:${sub.user_id}:${sub.league_id}:gw${run.eventId}`;
  const stored = await readKvJson(env.FPL_CACHE, rankKey, isStoredRank);

  const { shouldAlert, reason, notifiedTopN } = evaluateLeagueRankAlert(sub, currentRank, stored);

  const newStored: StoredLeagueRank = { rank: currentRank, notifiedTopN };
  await env.FPL_CACHE.put(rankKey, JSON.stringify(newStored), {
    expirationTtl: RANK_STORE_TTL_S,
  });

  if (!shouldAlert) return;

  const quietHours = await fetchUserQuietHours(env, sub.user_id);
  if (isInQuietHours(run.nowUtcHour, quietHours.start, quietHours.end)) return;

  const body = buildRankBody(reason, currentRank, leagueData.league.name);

  await dispatchNotification(env, {
    event: 'rank_swing',
    userIds: [sub.user_id],
    payload: {
      type: 'rank_swing',
      title: `League rank update`,
      body,
      url: buildDeepLink('rank_swing', { entryId: String(entryId) }),
      tag: `league-rank:${sub.user_id}:${sub.league_id}:gw${run.eventId}`,
    },
  });
}

export async function runLeagueRankAlertCheck(env: Env): Promise<void> {
  const bootstrap = await readKvJson(env.FPL_CACHE, 'fpl:/bootstrap-static/', isBootstrap);
  if (!bootstrap) return;

  const currentEvent = bootstrap.events.find((e) => e.is_current);
  if (!currentEvent) return;

  const entryIdByUser = await fetchProEntryIds(env);
  if (entryIdByUser.size === 0) return;

  const subs = await fetchAlertSubs(env, [...entryIdByUser.keys()]);
  if (subs.length === 0) return;

  const leagueStandingsCache = await loadLeagueStandings(env, subs);

  const nowUtcHour = new Date().getUTCHours();

  const run: RankAlertRun = {
    eventId: currentEvent.id,
    entryIdByUser,
    leagueStandingsCache,
    nowUtcHour,
  };
  for (const sub of subs) {
    await checkSubRank(env, sub, run);
  }
}
