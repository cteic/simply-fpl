import { CORS_HEADERS } from './http';
import { checkRateLimit, type KvStore } from './vs/timed-fetch';

export const PUBLIC_RATE_LIMIT = 120;
export const STATUS_RATE_LIMIT = 10;
export const SNAPSHOT_RATE_LIMIT = 30;
export const SLIM_RATE_LIMIT = 60;
export const FRANK_WEEKLY_RATE_LIMIT = 60;
/**
 * Live socket opens per IP per minute. A failing client reconnects at most every
 * 4 s (15 a minute), so 60 leaves room for a few users behind one shared IP.
 */
export const LIVE_WS_RATE_LIMIT = 60;
const RL_KEY_PREFIX = 'rl:';

/** A limit with its own named window, so the route does not share a counter. */
export interface BucketedRateLimit {
  limit: number;
  bucket: string;
  /** Let the request through when the KV counter fails, instead of failing the request. */
  failOpen?: boolean;
}

/**
 * Builds the KV key for one IP's window. A bucketed rule gets its own counter;
 * a bare number shares one counter with every route using that limit.
 */
function rateLimitKey(ip: string, rule: number | BucketedRateLimit): string {
  return typeof rule === 'number'
    ? `${RL_KEY_PREFIX}${rule}:${ip}`
    : `${RL_KEY_PREFIX}${rule.bucket}:${rule.limit}:${ip}`;
}

/**
 * Workers KV allows one write per key per second and throws past that. A burst
 * from one IP can hit it. A `failOpen` rule lets the request through on that
 * error; every other rule keeps failing the request as before.
 */
const RATE_LIMIT_UNAVAILABLE = { allowed: true, retryAfterSeconds: 0 };

function isFailOpen(rule: number | BucketedRateLimit): boolean {
  return typeof rule !== 'number' && rule.failOpen === true;
}

export async function enforceRateLimit(
  env: { FPL_CACHE: KvStore },
  ip: string,
  rule: number | BucketedRateLimit
): Promise<Response | null> {
  const limit = typeof rule === 'number' ? rule : rule.limit;
  const check = await checkRateLimit(env.FPL_CACHE, {
    ip: rateLimitKey(ip, rule),
    now: Date.now(),
    limit,
  }).catch((error: unknown) => {
    if (isFailOpen(rule)) return RATE_LIMIT_UNAVAILABLE;
    throw error;
  });
  if (!check.allowed) {
    return new Response(
      JSON.stringify({ error: 'rate_limited', retryAfterSeconds: check.retryAfterSeconds }),
      {
        status: 429,
        headers: {
          ...CORS_HEADERS,
          'Content-Type': 'application/json',
          'Retry-After': String(check.retryAfterSeconds),
        },
      }
    );
  }
  return null;
}
