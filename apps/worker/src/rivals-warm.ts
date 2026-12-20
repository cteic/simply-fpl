export const RIVALS_WARM_CRON = '0 * * * *';

/**
 * Once the deadline passes, a gameweek's picks, captaincy, chip and transfer
 * cost are fixed until FPL applies automatic substitutions when the gameweek
 * finishes. In that window the warm stores the picks under their own key, which
 * lives until the next gameweek's deadline. The proxy's full picks response
 * keeps its 60 s TTL, because its entry_history points and rank move live.
 */
export const FIXED_PICKS_MIN_TTL_SECONDS = 3600 + 300;
export const FIXED_PICKS_MAX_TTL_SECONDS = 7 * 24 * 3600;
export const PROXY_PICKS_TTL_SECONDS = 60;
const MARKER_TTL_SECONDS = 3600;
const TOP_ENTRIES_PER_LEAGUE = 50;

const RIVALS_WARM_CURSOR_KEY = 'rivals:warm:cursor';
/**
 * Workers Paid (Standard usage model) allows 10,000 subrequests per invocation,
 * and KV operations count towards it. A league costs at most 152: standings
 * fetch, three per entry for 50 entries, marker put. 30 leagues plus 6
 * per-tick calls is 4,566, under half the limit.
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

/** The KV key holding one entry's fixed picks for a live gameweek. */
export function fixedPicksKey(entryId: number, gw: number): string {
  return `picks:fixed:${gw}:${entryId}`;
}

/**
 * Set once the warm sees the gameweek finished. FPL then applies automatic
 * substitutions, so the proxy stops serving fixed copies for that gameweek
 * even to a client that still asks for them.
 */
export function fixedPicksRetiredKey(gw: number): string {
  return `picks:fixed:retired:${gw}`;
}

interface CurrentGw {
  id: number;
  isFinished: boolean;
  /** Seconds the fixed-picks key lives, or null when picks are not fixed yet. */
  fixedTtlSeconds: number | null;
}

interface BootstrapEvent {
  id: number;
  is_current?: boolean;
  is_next?: boolean;
  finished?: boolean;
  deadline_time?: string;
}

function isBootstrapEvent(value: unknown): value is BootstrapEvent {
  return (
    typeof value === 'object' && value !== null && 'id' in value && typeof value.id === 'number'
  );
}

function parseDeadline(event: BootstrapEvent | undefined): number {
  return event?.deadline_time ? Date.parse(event.deadline_time) : Number.NaN;
}

/**
 * Picks are fixed from the current deadline until the gameweek finishes. The
 * key lives until the next deadline, clamped to [one cron interval plus five
 * minutes, seven days]. Readers stop asking for it once the gameweek finishes,
 * so automatic substitutions come from the proxy's live response.
 */
export function fixedPicksTtlFor(
  current: BootstrapEvent,
  next: BootstrapEvent | undefined,
  now: number
): number | null {
  const deadline = parseDeadline(current);
  if (!Number.isFinite(deadline) || deadline > now || current.finished === true) return null;
  const nextDeadline = parseDeadline(next);
  const untilNext = Number.isFinite(nextDeadline)
    ? Math.floor((nextDeadline - now) / 1000)
    : FIXED_PICKS_MAX_TTL_SECONDS;
  return Math.min(Math.max(untilNext, FIXED_PICKS_MIN_TTL_SECONDS), FIXED_PICKS_MAX_TTL_SECONDS);
}

async function fetchCurrentGw(env: RivalsWarmEnv): Promise<CurrentGw | null> {
  const cached = await env.FPL_CACHE.get('fpl:/bootstrap-static/');
  const text = cached ?? (await fetchBootstrapText(env));
  if (!text) return null;
  try {
    const data: unknown = JSON.parse(text);
    if (typeof data !== 'object' || data === null || !('events' in data)) return null;
    if (!Array.isArray(data.events)) return null;
    const events = data.events.filter(isBootstrapEvent);
    const current = events.find((e) => e.is_current);
    if (!current) return null;
    const next = events.find((e) => e.is_next);
    return {
      id: current.id,
      isFinished: current.finished === true,
      fixedTtlSeconds: fixedPicksTtlFor(current, next, Date.now()),
    };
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

async function warmLeaguePicks(
  env: RivalsWarmEnv,
  leagueId: number,
  { id: gw, fixedTtlSeconds }: CurrentGw
): Promise<void> {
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
    const cacheKey =
      fixedTtlSeconds === null
        ? `fpl:/entry/${entry}/event/${gw}/picks/`
        : fixedPicksKey(entry, gw);
    const ttl = fixedTtlSeconds ?? PROXY_PICKS_TTL_SECONDS;
    const already = await env.FPL_CACHE.get(cacheKey);
    if (already !== null) return;
    const picksRes = await fetch(`${env.FPL_BASE_URL}/entry/${entry}/event/${gw}/picks/`, {
      headers: { 'User-Agent': 'SimplyFPL/1.0', Accept: 'application/json' },
    });
    if (!picksRes.ok) return;
    const body = await picksRes.text();
    await env.FPL_CACHE.put(cacheKey, body, { expirationTtl: ttl });
  });

  await env.FPL_CACHE.put(warmMarkerKey(gw, leagueId), new Date().toISOString(), {
    expirationTtl: MARKER_TTL_SECONDS,
  }).catch(() => undefined);
}

export async function runRivalsWarm(env: RivalsWarmEnv): Promise<void> {
  const gw = await fetchCurrentGw(env);
  if (gw === null) return;
  if (gw.isFinished) {
    await env.FPL_CACHE.put(fixedPicksRetiredKey(gw.id), '1', {
      expirationTtl: FIXED_PICKS_MAX_TTL_SECONDS,
    }).catch(() => undefined);
  }
  const leagueIds = await nextTrackedLeagueIds(env);
  if (leagueIds.length === 0) return;
  await forEachWithConcurrency(leagueIds, LEAGUE_CONCURRENCY, (id) => warmLeaguePicks(env, id, gw));
}
