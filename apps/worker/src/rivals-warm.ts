export const RIVALS_WARM_CRON = '0 * * * *';

const PICKS_TTL_SECONDS = 60;
const MARKER_TTL_SECONDS = 3600;
const TOP_ENTRIES_PER_LEAGUE = 50;

export const RIVALS_WARM_CURSOR_KEY = 'rivals:warm:cursor';
/**
 * Workers Paid (Standard usage model) allows 10,000 subrequests per invocation,
 * and KV operations count towards it. A league costs at most 153: marker get,
 * standings fetch, three per entry for 50 entries, marker put. 30 leagues plus
 * 6 per-tick calls is 4,596, under half the limit.
 * https://developers.cloudflare.com/workers/platform/limits/#subrequests
 */
export const LEAGUES_PER_TICK = 30;
export const PICKS_CONCURRENCY = 5;
export const LEAGUE_CONCURRENCY = 2;

interface RivalsWarmKv {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

export interface RivalsWarmEnv {
  FPL_CACHE: RivalsWarmKv;
  FPL_BASE_URL: string;
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE?: string;
}

interface LeaguePage {
  leagueIds: number[];
  rowCount: number;
  lastLeagueId: number | null;
}

function hasNumericLeagueId(row: unknown): row is { league_id: number } {
  return (
    typeof row === 'object' &&
    row !== null &&
    'league_id' in row &&
    typeof row.league_id === 'number' &&
    Number.isFinite(row.league_id)
  );
}

async function fetchLeaguePage(
  env: RivalsWarmEnv,
  afterLeagueId: number
): Promise<LeaguePage | null> {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE) return null;
  const params = new URLSearchParams({
    select: 'league_id',
    order: 'league_id.asc',
    limit: String(LEAGUES_PER_TICK),
    league_id: `gt.${afterLeagueId}`,
  });
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/user_leagues?${params.toString()}`, {
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE}`,
      Accept: 'application/json',
    },
  });
  if (!res.ok) return null;
  const body: unknown = await res.json();
  if (!Array.isArray(body)) return null;
  const rows = body.slice(0, LEAGUES_PER_TICK);
  const ids = rows.filter(hasNumericLeagueId).map((r) => r.league_id);
  return {
    leagueIds: [...new Set(ids)],
    rowCount: rows.length,
    lastLeagueId: ids.length > 0 ? Math.max(...ids) : null,
  };
}

function parseCursor(raw: string | null): number {
  const value = Number(raw ?? '0');
  return Number.isInteger(value) && value > 0 ? value : 0;
}

/**
 * Reads the next page of tracked leagues and advances the KV cursor. Pages are
 * keyset-paginated on league_id, so a full pass takes ceil(rows / LEAGUES_PER_TICK) ticks.
 * A short or empty page means the pass is complete and the cursor wraps to 0.
 */
async function nextTrackedLeagueIds(env: RivalsWarmEnv): Promise<number[]> {
  const cursor = parseCursor(await env.FPL_CACHE.get(RIVALS_WARM_CURSOR_KEY));
  let page = await fetchLeaguePage(env, cursor);
  if (page === null) return [];
  if (page.rowCount === 0 && cursor > 0) {
    page = await fetchLeaguePage(env, 0);
    if (page === null) return [];
  }
  const isPassComplete = page.rowCount < LEAGUES_PER_TICK || page.lastLeagueId === null;
  const nextCursor = isPassComplete ? 0 : page.lastLeagueId;
  await env.FPL_CACHE.put(RIVALS_WARM_CURSOR_KEY, String(nextCursor ?? 0)).catch(() => undefined);
  return page.leagueIds;
}

async function fetchCurrentGw(env: RivalsWarmEnv): Promise<number | null> {
  const cached = await env.FPL_CACHE.get('fpl:/bootstrap-static/');
  const text = cached ?? (await fetchBootstrapText(env));
  if (!text) return null;
  try {
    const data = JSON.parse(text) as {
      events?: { id: number; is_current?: boolean }[];
    };
    return data.events?.find((e) => e.is_current)?.id ?? null;
  } catch {
    return null;
  }
}

async function fetchBootstrapText(env: RivalsWarmEnv): Promise<string | null> {
  const res = await fetch(`${env.FPL_BASE_URL}/bootstrap-static/`, {
    headers: { 'User-Agent': 'SimplyFPL/1.0', Accept: 'application/json' },
  });
  return res.ok ? res.text() : null;
}

/** Runs `task` over `items` with at most `limit` tasks in flight at once. */
export async function forEachWithConcurrency<T>(
  items: readonly T[],
  limit: number,
  task: (item: T) => Promise<void>
): Promise<void> {
  let next = 0;
  async function worker(): Promise<void> {
    while (next < items.length) {
      const item = items[next];
      next += 1;
      if (item === undefined) continue;
      await task(item).catch(() => undefined);
    }
  }
  const workers = Array.from({ length: Math.min(limit, items.length) }, () => worker());
  await Promise.all(workers);
}

function warmMarkerKey(gw: number, leagueId: number): string {
  return `picks:warm:${gw}:${leagueId}`;
}

async function warmLeaguePicks(env: RivalsWarmEnv, leagueId: number, gw: number): Promise<void> {
  const marker = await env.FPL_CACHE.get(warmMarkerKey(gw, leagueId));
  if (marker !== null) return;

  const standingsUrl = `${env.FPL_BASE_URL}/leagues-classic/${leagueId}/standings/`;
  const standingsRes = await fetch(standingsUrl, {
    headers: { 'User-Agent': 'SimplyFPL/1.0', Accept: 'application/json' },
  });
  if (!standingsRes.ok) return;

  const raw = await standingsRes.json<{
    standings?: { results?: { entry: number }[] };
  }>();
  const entries = (raw.standings?.results ?? []).slice(0, TOP_ENTRIES_PER_LEAGUE);

  await forEachWithConcurrency(entries, PICKS_CONCURRENCY, async ({ entry }) => {
    const cacheKey = `fpl:/entry/${entry}/event/${gw}/picks/`;
    const already = await env.FPL_CACHE.get(cacheKey);
    if (already !== null) return;
    const picksRes = await fetch(`${env.FPL_BASE_URL}/entry/${entry}/event/${gw}/picks/`, {
      headers: { 'User-Agent': 'SimplyFPL/1.0', Accept: 'application/json' },
    });
    if (!picksRes.ok) return;
    const body = await picksRes.text();
    await env.FPL_CACHE.put(cacheKey, body, { expirationTtl: PICKS_TTL_SECONDS });
  });

  await env.FPL_CACHE.put(warmMarkerKey(gw, leagueId), new Date().toISOString(), {
    expirationTtl: MARKER_TTL_SECONDS,
  }).catch(() => undefined);
}

export async function runRivalsWarm(env: RivalsWarmEnv): Promise<void> {
  const [leagueIds, gw] = await Promise.all([nextTrackedLeagueIds(env), fetchCurrentGw(env)]);
  if (gw === null || leagueIds.length === 0) return;
  await forEachWithConcurrency(leagueIds, LEAGUE_CONCURRENCY, (id) => warmLeaguePicks(env, id, gw));
}
