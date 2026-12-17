/**
 * Build-time feature flags.
 *
 * Each flag is gated on a `NEXT_PUBLIC_FEATURE_*` env var that must equal the
 * literal string `'true'` for the feature to be enabled. Unset / any other
 * value = disabled. Flags are inlined at build time (no runtime fetch), so
 * toggling them = redeploy.
 *
 * Why a hard env-var flag instead of LaunchDarkly etc:
 *   - We only need binary on/off, no audience targeting or experiments yet
 *   - SDK adds bundle weight, which fights the launch speed/reliability USP
 *   - Cloudflare Pages env vars are per-environment (Prod/Preview) already
 *
 * If/when we want runtime flags or A/B tests, swap this module for a
 * provider client and the call sites stay the same.
 */

export const IS_AUTH_ENABLED = process.env.NEXT_PUBLIC_FEATURE_AUTH === 'true';
export const IS_PRICES_ENABLED = process.env.NEXT_PUBLIC_FEATURE_PRICES === 'true';
export const IS_PLANNER_ENABLED = process.env.NEXT_PUBLIC_FEATURE_PLANNER === 'true';
export const IS_FRANK_ONDEMAND_ENABLED = process.env.NEXT_PUBLIC_FEATURE_FRANK_ONDEMAND === 'true';
// Opens on-demand Frank questions to free and Pro users. The route reads its own
// server-side FEATURE_FRANK_FREE_TIER, so both must be set for the tier to work.
export const IS_FRANK_FREE_TIER_ENABLED =
  process.env.NEXT_PUBLIC_FEATURE_FRANK_FREE_TIER === 'true';
export const IS_WEB_PUSH_ENABLED = process.env.NEXT_PUBLIC_FEATURE_WEB_PUSH === 'true';
export const IS_NEWS_ENABLED = process.env.NEXT_PUBLIC_FEATURE_NEWS === 'true';
export const IS_SCOUT_ENABLED = process.env.NEXT_PUBLIC_FEATURE_SCOUT === 'true';
// The match-day log on the live-rank page: every squad event this gameweek.
export const IS_MATCH_DAY_LOG_ENABLED = process.env.NEXT_PUBLIC_FEATURE_MATCH_DAY_LOG === 'true';
export const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? '';
