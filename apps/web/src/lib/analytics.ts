import type { CaptureResult, Properties } from 'posthog-js';

export const ANALYTICS_EVENT = {
  PAGE_VIEWED: 'page_viewed',
  FEATURE_USED: 'feature_used',
  TIER_UPGRADE_STARTED: 'tier_upgrade_started',
  TIER_UPGRADE_COMPLETED: 'tier_upgrade_completed',
  FRANK_QUERY_SENT: 'frank_query_sent',
  NOTIFICATION_OPT_IN_SHOWN: 'notification_opt_in_shown',
  NOTIFICATION_OPT_IN_ACCEPTED: 'notification_opt_in_accepted',
  NOTIFICATION_OPT_IN_DISMISSED: 'notification_opt_in_dismissed',
  ERROR_BOUNDARY_TRIGGERED: 'error_boundary_triggered',
} as const;

// Strips numeric path segments so FPL entry/league IDs never reach PostHog.
// /rivals/12345 → /rivals/:id   /h2h/99/vs/101 → /h2h/:id/vs/:id
export function sanitizePath(path: string): string {
  return path.replace(/\/\d+/g, '/:id');
}

// Matches posthog-js URL properties: $current_url, $pathname, $referrer and their
// $initial_*, $session_entry_* and $prev_pageview_* variants.
const URL_PROPERTY_KEY = /^\$(?:[a-z_]+_)?(?:url|pathname|referrer)$/;

// Keeps the origin, strips numeric path segments, and drops the query and hash.
// Values that are not absolute URLs (paths, "$direct") get sanitizePath only.
export function sanitizeUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return sanitizePath(value);
  }
  if (url.origin === 'null') return sanitizePath(value);
  return `${url.origin}${sanitizePath(url.pathname)}`;
}

export function sanitizeUrlProperties(properties: Properties): Properties {
  const sanitized: Properties = { ...properties };
  for (const [key, value] of Object.entries(sanitized)) {
    if (typeof value === 'string' && URL_PROPERTY_KEY.test(key)) {
      sanitized[key] = sanitizeUrl(value);
    }
  }
  return sanitized;
}

// posthog-js `before_send` hook. Default properties carry the page URL, and
// routes such as /h2h/<entryA>/<entryB> and /rivals/<leagueId> hold FPL IDs.
export function sanitizeCaptureResult(event: CaptureResult | null): CaptureResult | null {
  if (!event) return null;
  const sanitized: CaptureResult = {
    ...event,
    properties: sanitizeUrlProperties(event.properties),
  };
  if (event.$set) sanitized.$set = sanitizeUrlProperties(event.$set);
  if (event.$set_once) sanitized.$set_once = sanitizeUrlProperties(event.$set_once);
  return sanitized;
}

// SHA-256 of (salt + userId) using the Web Crypto API.
// Always called server-side via /api/analytics/identity so the salt stays private.
export async function hashUserId(salt: string, userId: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(salt + userId);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}
