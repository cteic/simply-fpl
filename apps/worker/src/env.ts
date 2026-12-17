import type { BrowserWorker } from '@cloudflare/puppeteer';

export interface Env {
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
