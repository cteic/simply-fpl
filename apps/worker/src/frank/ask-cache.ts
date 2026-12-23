import { constantTimeEqual } from '../live-gw/guard';

export interface AskCacheEnv {
  FRANK_WEEKLY_CACHE: KVNamespace;
  FRANK_CACHE_WRITE_SECRET?: string;
}

const FRANK_ASK_CACHE_TTL_SECONDS = 24 * 60 * 60;

/**
 * The only keys this route may read or write: "frank:ask:<question hash>:<squad hash>".
 * The namespace also holds the weekly advice, which has its own route.
 */
const ASK_CACHE_KEY_PATTERN = /^frank:ask:[0-9a-f]{8}:[0-9a-f]{8}$/;

function invalidKeyResponse(key: string): Response | null {
  if (!key) {
    return new Response(JSON.stringify({ error: 'key required' }), {
      status: 400,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }
  if (!ASK_CACHE_KEY_PATTERN.test(key)) {
    return new Response(JSON.stringify({ error: 'invalid key' }), {
      status: 400,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }
  return null;
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Frank-Cache-Secret',
};

export async function handleFrankAskCacheGet(env: AskCacheEnv, key: string): Promise<Response> {
  const invalidKey = invalidKeyResponse(key);
  if (invalidKey) return invalidKey;

  const cached = await env.FRANK_WEEKLY_CACHE.get(key, 'text');
  if (cached) {
    return new Response(cached, {
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json', 'X-Cache': 'HIT' },
    });
  }

  return new Response(JSON.stringify({ error: 'not found' }), {
    status: 404,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json', 'X-Cache': 'MISS' },
  });
}

export async function handleFrankAskCachePut(
  env: AskCacheEnv,
  key: string,
  request: Request
): Promise<Response> {
  const secret = request.headers.get('X-Frank-Cache-Secret');
  if (
    !env.FRANK_CACHE_WRITE_SECRET ||
    secret === null ||
    !constantTimeEqual(secret, env.FRANK_CACHE_WRITE_SECRET)
  ) {
    return new Response(JSON.stringify({ error: 'Forbidden' }), {
      status: 403,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  const invalidKey = invalidKeyResponse(key);
  if (invalidKey) return invalidKey;

  let body: string;
  try {
    body = await request.text();
    JSON.parse(body);
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
      status: 400,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  await env.FRANK_WEEKLY_CACHE.put(key, body, { expirationTtl: FRANK_ASK_CACHE_TTL_SECONDS });

  return new Response(JSON.stringify({ ok: true }), {
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}
