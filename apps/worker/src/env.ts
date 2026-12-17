import type { BrowserWorker } from '@cloudflare/puppeteer';

/**
 * The part of the Workers Rate Limiting binding this worker uses. Each binding
 * carries a fixed limit and period, set in wrangler.toml.
 */
export interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

/** One binding per rate-limit rule; see the [[ratelimits]] blocks in wrangler.toml. */
export interface RateLimitBindings {
  RL_PUBLIC: RateLimiter;
  RL_STATUS: RateLimiter;
  RL_SNAPSHOT: RateLimiter;
  RL_SLIM: RateLimiter;
  RL_FRANK_WEEKLY: RateLimiter;
  RL_LIVE_WS: RateLimiter;
}

export interface Env extends RateLimitBindings {
  FPL_CACHE: KVNamespace;
  FRANK_WEEKLY_CACHE: KVNamespace;
  LIVE_GW: DurableObjectNamespace;
  COHORT_LOCK: DurableObjectNamespace;
  VS_BUCKET: R2Bucket;
  RECORDINGS_R2?: R2Bucket;
  BROWSER: BrowserWorker;
  FPL_BASE_URL: string;
  BOOTSTRAP_TTL: string;
  LIVE_GW_TTL: string;
  ENTRY_TTL: string;
  LEAGUE_TTL: string;
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE?: string;
  ANTHROPIC_API_KEY?: string;
  GIT_SHA?: string;
  ENVIRONMENT?: string;
  VS_DEBUG_TOKEN?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
  NOTIFY_DISPATCH_SECRET?: string;
  FRANK_CACHE_WRITE_SECRET?: string;
  LIVE_INTERNAL_SECRET?: string;
}
