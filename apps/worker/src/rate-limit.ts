import type { RateLimitBindings } from './env';
import { CORS_HEADERS } from './http';

/**
 * Every [[ratelimits]] binding in wrangler.toml uses a 60-second period. The
 * binding gives no reset time, so a 429 tells the client to wait one period.
 */
export const RATE_LIMIT_PERIOD_SECONDS = 60;

/** A rate-limit rule: which binding counts it, and the key prefix for its counter. */
export interface RateLimitRule {
  binding: keyof RateLimitBindings;
  /** Routes that share a binding keep separate counters when their buckets differ. */
  bucket: string;
}

/**
 * The limit for each rule lives on its binding in wrangler.toml:
 * public 120, status 10, snapshot 30, slim 60, Frank weekly 60, live socket 60
 * requests per IP per minute. A failing live client reconnects at most every
 * 4 s (15 a minute), so 60 leaves room for a few users behind one shared IP.
 */
export const RATE_LIMITS = {
  public: { binding: 'RL_PUBLIC', bucket: 'public' },
  cohorts: { binding: 'RL_PUBLIC', bucket: 'cohorts' },
  newsTeams: { binding: 'RL_PUBLIC', bucket: 'news-teams' },
  rankCurve: { binding: 'RL_PUBLIC', bucket: 'rank-curve' },
  frankAskCache: { binding: 'RL_PUBLIC', bucket: 'frank-ask-cache' },
  status: { binding: 'RL_STATUS', bucket: 'status' },
  snapshot: { binding: 'RL_SNAPSHOT', bucket: 'snapshot' },
  prices: { binding: 'RL_SLIM', bucket: 'prices' },
  bootstrapSlim: { binding: 'RL_SLIM', bucket: 'bootstrap-slim' },
  fixturesSlim: { binding: 'RL_SLIM', bucket: 'fixtures-slim' },
  leagueSummary: { binding: 'RL_SLIM', bucket: 'league-summary' },
  frankWeekly: { binding: 'RL_FRANK_WEEKLY', bucket: 'frank-weekly' },
  liveWs: { binding: 'RL_LIVE_WS', bucket: 'live-ws' },
} as const satisfies Record<string, RateLimitRule>;

export function rateLimitKey(rule: RateLimitRule, ip: string): string {
  return `${rule.bucket}:${ip}`;
}

/**
 * Asks the binding whether this IP is under the rule's limit. When the binding
 * throws or is missing, the request goes through: a broken limiter must not
 * take the API down with it.
 */
async function isWithinLimit(
  env: Partial<RateLimitBindings>,
  ip: string,
  rule: RateLimitRule
): Promise<boolean> {
  try {
    const limiter = env[rule.binding];
    if (!limiter) throw new Error(`binding ${rule.binding} is not configured`);
    const { success } = await limiter.limit({ key: rateLimitKey(rule, ip) });
    return success;
  } catch (error: unknown) {
    console.warn(`rate-limit: ${rule.bucket} check failed, allowing request: ${String(error)}`);
    return true;
  }
}

export async function enforceRateLimit(
  env: Partial<RateLimitBindings>,
  ip: string,
  rule: RateLimitRule
): Promise<Response | null> {
  if (await isWithinLimit(env, ip, rule)) return null;
  return new Response(
    JSON.stringify({ error: 'rate_limited', retryAfterSeconds: RATE_LIMIT_PERIOD_SECONDS }),
    {
      status: 429,
      headers: {
        ...CORS_HEADERS,
        'Content-Type': 'application/json',
        'Retry-After': String(RATE_LIMIT_PERIOD_SECONDS),
      },
    }
  );
}
