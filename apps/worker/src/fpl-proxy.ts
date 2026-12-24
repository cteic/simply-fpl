import { cachePutOptions, readWithEarlyRefresh, type RefreshKv } from './cache-refresh';
import type { RateLimitBindings } from './env';
import { CORS_HEADERS, jsonResponse } from './http';
import { buildFplPassthroughTarget, matchFplRoute } from './passthrough';
import { enforceRateLimit, RATE_LIMITS } from './rate-limit';
import { fixedPicksKey, fixedPicksRetiredKey } from './rivals-warm';
import type { KvStore } from './vs/timed-fetch';

export interface FplCache extends KvStore, RefreshKv {
  get(key: string, type: 'text'): Promise<string | null>;
  get(key: string, type: 'json'): Promise<unknown>;
  put(
    key: string,
    value: string,
    options?: { expirationTtl?: number; metadata?: unknown }
  ): Promise<void>;
}

export interface FplProxyEnv extends Pick<RateLimitBindings, 'RL_PUBLIC'> {
  FPL_CACHE: FplCache;
  FPL_BASE_URL: string;
}

export type FplProxyContext = Pick<ExecutionContext, 'waitUntil'>;

// Route → cache TTL mapping (seconds)
function getTtl(pathname: string): number {
  if (pathname.includes('bootstrap-static')) return 3600; // 1 hour
  if (pathname.includes('/live/')) return 60; // 1 minute
  if (pathname.includes('leagues-classic')) return 90; // 90 seconds
  if (pathname.includes('/entry/') && pathname.includes('/picks/')) return 60;
  if (pathname.includes('/entry/')) return 300;
  if (pathname.includes('/fixtures/')) return 600; // 10 minutes
  return 120;
}

interface CacheTarget {
  cacheKey: string;
  upstreamUrl: string;
  ttl: number;
}

// LiveGwDO writes each changed /event/{gw}/live/ snapshot to `live:gw:{gw}`
// (RFC 001 section 4). The HTTP fallback serves that mirror first, so polling
// clients see the DO's latest poll instead of a proxy copy up to a minute old.
function liveMirrorKey(pathname: string): string | null {
  const match = /^\/event\/(\d+)\/live\/?$/.exec(pathname);
  return match?.[1] ? `live:gw:${match[1]}` : null;
}

async function readLiveMirror(env: FplProxyEnv, pathname: string): Promise<Response | null> {
  const key = liveMirrorKey(pathname);
  if (key === null) return null;
  const mirrored = await env.FPL_CACHE.get(key, 'text').catch(() => null);
  if (!mirrored) return null;
  return new Response(mirrored, {
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json',
      'X-Cache': 'MIRROR',
    },
  });
}

// `?fixed=1` on /entry/{id}/event/{gw}/picks/ asks for the copy the rivals warm
// stores while a gameweek is live (`X-Cache: FIXED`). Its picks, captaincy,
// chip and transfer cost are exact; its entry_history points and rank are as
// of the warm. Without that copy, or once the warm has seen the gameweek
// finish, the request falls through to the normal 60 s picks cache, and FPL
// never sees the parameter.
const PICKS_PATH = /^\/entry\/(\d+)\/event\/(\d+)\/picks\/$/;

async function readFixedPicks(
  env: FplProxyEnv,
  pathname: string,
  params: URLSearchParams
): Promise<Response | null> {
  if (params.get('fixed') !== '1') return null;
  const match = PICKS_PATH.exec(pathname);
  if (!match?.[1] || !match[2]) return null;
  const gw = Number(match[2]);
  const isRetired = await env.FPL_CACHE.get(fixedPicksRetiredKey(gw), 'text').catch(() => null);
  if (isRetired !== null) return null;
  const fixed = await env.FPL_CACHE.get(fixedPicksKey(Number(match[1]), gw), 'text').catch(
    () => null
  );
  if (!fixed) return null;
  return new Response(fixed, {
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json', 'X-Cache': 'FIXED' },
  });
}

async function fetchWithCache(
  env: FplProxyEnv,
  ctx: FplProxyContext,
  { cacheKey, upstreamUrl, ttl }: CacheTarget
): Promise<Response> {
  // Try KV cache first
  const cached = await readWithEarlyRefresh(env.FPL_CACHE, ctx, { cacheKey, upstreamUrl, ttl });
  if (cached) {
    return new Response(cached, {
      headers: {
        ...CORS_HEADERS,
        'Content-Type': 'application/json',
        'X-Cache': 'HIT',
      },
    });
  }

  // Fetch from FPL
  const upstream = await fetch(upstreamUrl, {
    headers: {
      'User-Agent': 'SimplyFPL/1.0',
      Accept: 'application/json',
    },
  });

  if (!upstream.ok) {
    return new Response(JSON.stringify({ error: 'FPL API error', status: upstream.status }), {
      status: upstream.status,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  const body = await upstream.text();

  // Store in KV (fire and forget)
  ctx.waitUntil(
    env.FPL_CACHE.put(cacheKey, body, cachePutOptions(ttl)).catch(() => {
      // KV write failure is non-fatal
    })
  );

  return new Response(body, {
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json',
      'X-Cache': 'MISS',
    },
  });
}

export async function handleFplProxy(
  env: FplProxyEnv,
  ctx: FplProxyContext,
  { url, clientIp }: { url: URL; clientIp: string }
): Promise<Response> {
  // Route: /fpl/* → proxy to FPL API
  const fplMatch = /^\/fpl(\/.+)$/.exec(url.pathname);
  if (!fplMatch?.[1]) {
    return jsonResponse({ error: 'Not found', path: url.pathname }, 404);
  }

  const fplPath = fplMatch[1];
  if (!matchFplRoute(fplPath)) {
    return jsonResponse({ error: 'Not found', path: url.pathname }, 404);
  }

  const rlFpl = await enforceRateLimit(env, clientIp, RATE_LIMITS.public);
  if (rlFpl) return rlFpl;

  const { upstreamUrl, cacheKey } = buildFplPassthroughTarget(
    env.FPL_BASE_URL,
    fplPath,
    url.search
  );
  const mirrored = await readLiveMirror(env, fplPath);
  if (mirrored) return mirrored;
  const fixed = await readFixedPicks(env, fplPath, url.searchParams);
  if (fixed) return fixed;

  const ttl = getTtl(fplPath);

  return fetchWithCache(env, ctx, { cacheKey, upstreamUrl, ttl });
}
