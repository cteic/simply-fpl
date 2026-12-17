// Plain JS so next.config.js can import it without a build step.

/** One year, the minimum the HSTS preload list accepts. */
export const HSTS_MAX_AGE_SECONDS = 31536000;

/**
 * Headers sent on every route.
 * @param {{ csp: string, isProduction: boolean }} options
 * @returns {{ key: string, value: string }[]}
 */
export function securityHeaders({ csp, isProduction }) {
  const headers = [
    { key: 'Content-Security-Policy', value: csp },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'X-Frame-Options', value: 'DENY' },
  ];
  // Production only: HSTS on localhost would pin http://localhost to HTTPS in
  // the developer's browser.
  if (isProduction) {
    headers.push({
      key: 'Strict-Transport-Security',
      value: `max-age=${HSTS_MAX_AGE_SECONDS}; includeSubDomains`,
    });
  }
  return headers;
}
