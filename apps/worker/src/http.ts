export const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

export interface CachedResult {
  status: number;
  body: unknown;
  cache: string;
}

export function cachedResultResponse(result: CachedResult): Response {
  return new Response(JSON.stringify(result.body), {
    status: result.status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json',
      'X-Cache': result.cache,
    },
  });
}

export function isPath(url: URL, path: string): boolean {
  return url.pathname === path || url.pathname === `${path}/`;
}
