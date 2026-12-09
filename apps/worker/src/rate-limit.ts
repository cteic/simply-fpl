import type { Env } from './env';
import { CORS_HEADERS } from './http';
import { checkRateLimit } from './vs/timed-fetch';

export const PUBLIC_RATE_LIMIT = 120;
export const STATUS_RATE_LIMIT = 10;
const RL_KEY_PREFIX = 'rl:';

export async function enforceRateLimit(
  env: Env,
  ip: string,
  limit: number
): Promise<Response | null> {
  const check = await checkRateLimit(env.FPL_CACHE, {
    ip: `${RL_KEY_PREFIX}${limit}:${ip}`,
    now: Date.now(),
    limit,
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
