import type { RateLimitBindings } from './env';
import { CORS_HEADERS, jsonResponse } from './http';
import { buildFplPassthroughTarget, matchFplRoute } from './passthrough';
import { enforceRateLimit, RATE_LIMITS } from './rate-limit';
import type { KvStore } from './vs/timed-fetch';

export interface FplCache extends KvStore {
  get(key: string, type: 'text'): Promise<string | null>;
  get(key: string, type: 'json'): Promise<unknown>;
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

async function fetchWithCache(
  env: FplProxyEnv,
  ctx: FplProxyContext,
  { cacheKey, upstreamUrl, ttl }: CacheTarget
): Promise<Response> {
  // Try KV cache first
  const cached = await env.FPL_CACHE.get(cacheKey, 'text');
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
    env.FPL_CACHE.put(cacheKey, body, { expirationTtl: ttl }).catch(() => {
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
  const ttl = getTtl(fplPath);

  return fetchWithCache(env, ctx, { cacheKey, upstreamUrl, ttl });
}
