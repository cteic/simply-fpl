import { handleBootstrapSlim } from './bootstrap';
import { handleCohortAggregates } from './cohort/serve';
import type { Env } from './env';
import { handleFixturesSlim } from './fixtures';
import { handleFplProxy } from './fpl-proxy';
import { handleFrankAskCacheGet, handleFrankAskCachePut } from './frank/ask-cache';
import { handleFrankWeekly } from './frank/weekly-cache';
import { cachedResultResponse, CORS_HEADERS, isPath, jsonResponse } from './http';
import { handleKit } from './kits';
import { handleLeagueSummary } from './leagues';
import { handleLiveWs } from './live-gw/route';
import { handleEntryNews, handleNewsTeams } from './news';
import { handleNotifyDispatch } from './notify-route';
import { handlePrices } from './prices';
import { handleRankCurve } from './rank-curve';
import { enforceRateLimit, RATE_LIMITS } from './rate-limit';
import { handleRetrievalSearch } from './retrieval/serve';
import { handleRivalProfile } from './rival-profile';
import { handleEntrySnapshot } from './snapshot';
import { handleStatus } from './status';
import {
  handleVsData,
  handleVsDebugMeasure,
  handleVsScreenshot,
  handleVsTimedFetch,
} from './vs/routes';

interface RouteContext {
  request: Request;
  env: Env;
  ctx: ExecutionContext;
  url: URL;
  clientIp: string;
}

type Route = (rc: RouteContext) => Promise<Response | null> | Response | null;

async function routeCohortAggregates({
  request,
  env,
  url,
  clientIp,
}: RouteContext): Promise<Response | null> {
  const cohortMatch = /^\/cohorts\/gw(\d+)\/aggregates\.json$/.exec(url.pathname);
  if (cohortMatch?.[1] && (request.method === 'GET' || request.method === 'HEAD')) {
    const rlCohorts = await enforceRateLimit(env, clientIp, RATE_LIMITS.cohorts);
    if (rlCohorts) return rlCohorts;
    return handleCohortAggregates(env, Number(cohortMatch[1]), request.method);
  }
  return null;
}

function routeFrankAskCachePut({ request, env, url }: RouteContext): Promise<Response> | null {
  if (request.method === 'PUT' && isPath(url, '/frank/ask-cache')) {
    const key = url.searchParams.get('key') ?? '';
    return handleFrankAskCachePut(env, key, request);
  }
  return null;
}

function routeNotifyDispatch({ request, env, url }: RouteContext): Promise<Response> | null {
  if (request.method === 'POST' && isPath(url, '/notify/dispatch')) {
    return handleNotifyDispatch(env, request);
  }
  return null;
}

function routeMethodNotAllowed({ request }: RouteContext): Response | null {
  if (request.method !== 'GET') {
    return new Response('Method not allowed', { status: 405 });
  }
  return null;
}

// Route: /status → health check (uptime monitor target)
async function routeStatus({ env, url, clientIp }: RouteContext): Promise<Response | null> {
  if (!isPath(url, '/status')) return null;
  const rlStatus = await enforceRateLimit(env, clientIp, RATE_LIMITS.status);
  if (rlStatus) return rlStatus;
  return handleStatus(env);
}

// Route: /live/ws?gw=N → LiveGwDO WebSocket
// ?replay=<id>&speed=<n> reuses the same route but isolates state in a separate
// DO. Replay and ?capture-tick are internal and need the internal secret header.
function routeLiveWs({ request, env, url, clientIp }: RouteContext): Promise<Response> | null {
  if (!isPath(url, '/live/ws')) return null;
  return handleLiveWs({ request, env, url, clientIp });
}

// Route: /kits/* → FPL kit image proxy
function routeKits({ ctx, url }: RouteContext): Promise<Response> | null {
  if (url.pathname.startsWith('/kits/')) {
    return handleKit(ctx, url.pathname);
  }
  return null;
}

function routeVs({ request, env, url }: RouteContext): Promise<Response> | null {
  if (isPath(url, '/vs/data')) {
    return handleVsData(env);
  }

  const screenshotMatch = /^\/vs\/screenshot\/([^/]+)\/([^/]+?)(?:\.jpg)?\/?$/.exec(url.pathname);
  if (screenshotMatch?.[1] && screenshotMatch[2]) {
    return handleVsScreenshot(env, screenshotMatch[1], screenshotMatch[2]);
  }

  if (isPath(url, '/vs/debug-measure')) {
    return handleVsDebugMeasure(env, request);
  }

  if (isPath(url, '/vs/timed-fetch')) {
    return handleVsTimedFetch(env, request);
  }
  return null;
}

async function routeEntrySnapshot({
  env,
  ctx,
  url,
  clientIp,
}: RouteContext): Promise<Response | null> {
  const snapshotMatch = /^\/snapshot\/entry\/(\d+)\/?$/.exec(url.pathname);
  if (!snapshotMatch?.[1]) return null;
  const rlSnapshot = await enforceRateLimit(env, clientIp, RATE_LIMITS.snapshot);
  if (rlSnapshot) return rlSnapshot;
  const entryId = Number(snapshotMatch[1]);
  const result = await handleEntrySnapshot(env, ctx, entryId);
  return jsonResponse(result.body, result.status);
}

// Route: /rival-profile/:id[?user=N] → a rival's habit profile and predicted
// next captain (RFC 008). ?user is the viewer's own entry, which the
// hits-when-behind figure is measured against.
async function routeRivalProfile({
  env,
  ctx,
  url,
  clientIp,
}: RouteContext): Promise<Response | null> {
  const profileMatch = /^\/rival-profile\/(\d+)\/?$/.exec(url.pathname);
  if (!profileMatch?.[1]) return null;
  const rlProfile = await enforceRateLimit(env, clientIp, RATE_LIMITS.public);
  if (rlProfile) return rlProfile;
  const entryId = Number(profileMatch[1]);
  const userEntryId = parseNumericParam(url, 'user');
  return cachedResultResponse(
    await handleRivalProfile(
      env,
      ctx,
      userEntryId === undefined ? { entryId } : { entryId, userEntryId }
    )
  );
}

// Route: /news/teams → collated player injury/suspension news per club
async function routeNewsTeams({ env, ctx, url, clientIp }: RouteContext): Promise<Response | null> {
  if (!isPath(url, '/news/teams')) return null;
  const rlNewsTeams = await enforceRateLimit(env, clientIp, RATE_LIMITS.newsTeams);
  if (rlNewsTeams) return rlNewsTeams;
  return cachedResultResponse(await handleNewsTeams(env, ctx));
}

// Route: /news/entry/:id → news filtered to that entry's current squad
async function routeEntryNews({ env, ctx, url, clientIp }: RouteContext): Promise<Response | null> {
  const entryNewsMatch = /^\/news\/entry\/(\d+)\/?$/.exec(url.pathname);
  if (!entryNewsMatch?.[1]) return null;
  const rlNews = await enforceRateLimit(env, clientIp, RATE_LIMITS.public);
  if (rlNews) return rlNews;
  const entryId = Number(entryNewsMatch[1]);
  return cachedResultResponse(await handleEntryNews(env, ctx, entryId));
}

// Route: /fpl/prices → slim, server-side-computed price-change predictions.
// Returns ~5KB instead of shipping the full 200KB bootstrap to the client.
async function routePrices({ env, ctx, url, clientIp }: RouteContext): Promise<Response | null> {
  if (!isPath(url, '/fpl/prices')) return null;
  const rlPrices = await enforceRateLimit(env, clientIp, RATE_LIMITS.prices);
  if (rlPrices) return rlPrices;
  return cachedResultResponse(await handlePrices(env, ctx));
}

// Route: /fpl/rank-curve → FPL's own points-to-rank curve for the latest
// settled gameweek, sampled from the global league and cached per GW. This
// is what the live-rank estimate reads instead of modelling a
// distribution.
async function routeRankCurve({ env, ctx, url, clientIp }: RouteContext): Promise<Response | null> {
  if (!isPath(url, '/fpl/rank-curve')) return null;
  const rlRankCurve = await enforceRateLimit(env, clientIp, RATE_LIMITS.rankCurve);
  if (rlRankCurve) return rlRankCurve;
  return cachedResultResponse(await handleRankCurve(env, ctx));
}

// Route: /fpl/bootstrap-static-slim → bootstrap projected to the fields the
// UI renders (~16KB gzipped vs ~210KB for the raw passthrough).
async function routeBootstrapSlim({
  env,
  ctx,
  url,
  clientIp,
}: RouteContext): Promise<Response | null> {
  if (!isPath(url, '/fpl/bootstrap-static-slim')) return null;
  const rlBootstrap = await enforceRateLimit(env, clientIp, RATE_LIMITS.bootstrapSlim);
  if (rlBootstrap) return rlBootstrap;
  return cachedResultResponse(await handleBootstrapSlim(env, ctx));
}

function parseNumericParam(url: URL, name: string): number | undefined {
  const param = url.searchParams.get(name);
  return param !== null && /^\d+$/.test(param) ? Number(param) : undefined;
}

// Route: /fpl/fixtures-slim[?event=N] → fixtures with the per-fixture stats
// blob dropped (~90% smaller gzipped). Optional ?event filters to one GW.
async function routeFixturesSlim({
  env,
  ctx,
  url,
  clientIp,
}: RouteContext): Promise<Response | null> {
  if (!isPath(url, '/fpl/fixtures-slim')) return null;
  const rlFixtures = await enforceRateLimit(env, clientIp, RATE_LIMITS.fixturesSlim);
  if (rlFixtures) return rlFixtures;
  const eventId = parseNumericParam(url, 'event');
  return cachedResultResponse(await handleFixturesSlim(env, ctx, eventId));
}

// Route: /fpl/leagues/:id/summary[?page=N] → classic-league standings with
// the new_entries block and league metadata stripped.
async function routeLeagueSummary({
  env,
  ctx,
  url,
  clientIp,
}: RouteContext): Promise<Response | null> {
  const leagueSummaryMatch = /^\/fpl\/leagues\/(\d+)\/summary\/?$/.exec(url.pathname);
  if (!leagueSummaryMatch?.[1]) return null;
  const rlLeague = await enforceRateLimit(env, clientIp, RATE_LIMITS.leagueSummary);
  if (rlLeague) return rlLeague;
  const leagueId = Number(leagueSummaryMatch[1]);
  const page = parseNumericParam(url, 'page') ?? 1;
  return cachedResultResponse(await handleLeagueSummary(env, ctx, { leagueId, page }));
}

async function routeFrank({ env, url, clientIp }: RouteContext): Promise<Response | null> {
  // Route: /frank/ask-cache → on-demand question KV cache
  if (isPath(url, '/frank/ask-cache')) {
    const rlAskCache = await enforceRateLimit(env, clientIp, RATE_LIMITS.frankAskCache);
    if (rlAskCache) return rlAskCache;
    const key = url.searchParams.get('key') ?? '';
    return handleFrankAskCacheGet(env, key);
  }

  // Route: /frank/weekly → cached AI weekly advice
  if (isPath(url, '/frank/weekly')) {
    const rlWeekly = await enforceRateLimit(env, clientIp, RATE_LIMITS.frankWeekly);
    if (rlWeekly) return rlWeekly;
    return handleFrankWeekly(env);
  }
  return null;
}

// Route: /retrieval/search?q=...&limit=N → facts from the archived season,
// each with the chunk id a citation quotes, plus prompt-ready grounding text.
// Frank and the MCP tool both read this. Served from the committed index, so
// there is no upstream call and nothing to cache in KV. A finished season is
// immutable, hence the long Cache-Control on a successful lookup.
function routeRetrievalSearch({ url }: RouteContext): Response | null {
  if (!isPath(url, '/retrieval/search')) return null;
  const result = handleRetrievalSearch(url.searchParams.get('q'), url.searchParams.get('limit'));
  return new Response(JSON.stringify(result.body), {
    status: result.status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json',
      'Cache-Control': result.status === 200 ? 'public, max-age=3600' : 'no-store',
    },
  });
}

const ROUTES: Route[] = [
  routeCohortAggregates,
  routeFrankAskCachePut,
  routeNotifyDispatch,
  routeMethodNotAllowed,
  routeStatus,
  routeLiveWs,
  routeKits,
  routeVs,
  routeEntrySnapshot,
  routeRivalProfile,
  routeNewsTeams,
  routeEntryNews,
  routePrices,
  routeRankCurve,
  routeBootstrapSlim,
  routeFixturesSlim,
  routeRetrievalSearch,
  routeLeagueSummary,
  routeFrank,
];

export async function routeRequest(
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  const url = new URL(request.url);

  // CORS preflight
  if (request.method === 'OPTIONS') {
    return new Response(null, { headers: CORS_HEADERS });
  }

  const clientIp =
    request.headers.get('CF-Connecting-IP') ?? request.headers.get('X-Forwarded-For') ?? '0.0.0.0';

  const rc: RouteContext = { request, env, ctx, url, clientIp };
  for (const route of ROUTES) {
    const response = await route(rc);
    if (response) return response;
  }

  return handleFplProxy(env, ctx, { url, clientIp });
}
