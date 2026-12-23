interface TimedFetchResult {
  target: string;
  url: string;
  durationMs: number;
  statusCode: number;
  bytesReceived: number;
  timedAt: string;
}

export interface KvStore {
  get(key: string, type: 'json'): Promise<unknown>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

export interface TimedFetchEnv {
  FPL_CACHE: KvStore;
}

interface TargetFetchResult {
  status: number;
  body: ArrayBuffer;
}

export interface TargetFetcher {
  fetch(url: string): Promise<TargetFetchResult>;
}

const VALID_TARGETS = {
  simplyfpl: 'https://simplyfpl.com/',
  livefpl: 'https://livefpl.net/',
} as const;

type TargetKey = keyof typeof VALID_TARGETS;

const RATE_LIMIT = 30;
const RATE_WINDOW_SECS = 60;
const RATE_KEY_PREFIX = 'vs:rl:';

/**
 * A measurement is reused for this long, so the worker fetches each target at
 * most once in the window however many clients ask.
 */
const RESULT_TTL_SECS = 60;
const RESULT_KEY_PREFIX = 'vs:timed:';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function isTargetKey(value: string): value is TargetKey {
  return value === 'simplyfpl' || value === 'livefpl';
}

interface RateLimitRecord {
  count: number;
  windowStart: number;
}

const RESULT_STRING_FIELDS = ['target', 'url', 'timedAt'];
const RESULT_NUMBER_FIELDS = ['durationMs', 'statusCode', 'bytesReceived'];

function isTimedFetchResult(value: unknown): value is TimedFetchResult {
  if (typeof value !== 'object' || value === null) return false;
  return (
    RESULT_STRING_FIELDS.every((field) => typeof Reflect.get(value, field) === 'string') &&
    RESULT_NUMBER_FIELDS.every((field) => typeof Reflect.get(value, field) === 'number')
  );
}

function timedFetchResponse(result: TimedFetchResult): Response {
  return new Response(JSON.stringify(result), {
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

function isRateLimitRecord(value: unknown): value is RateLimitRecord {
  if (typeof value !== 'object' || value === null) return false;
  return (
    'count' in value &&
    typeof value.count === 'number' &&
    'windowStart' in value &&
    typeof value.windowStart === 'number'
  );
}

export interface RateLimitRequest {
  ip: string;
  now: number;
  limit?: number;
}

export async function checkRateLimit(
  kv: KvStore,
  { ip, now, limit = RATE_LIMIT }: RateLimitRequest
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const key = `${RATE_KEY_PREFIX}${ip}`;
  const existing = await kv.get(key, 'json');

  // A fixed window: once it has run its full length, the next request opens a new one. The KV
  // expiry alone cannot close it, because every allowed request renews that expiry.
  const isWindowOpen =
    isRateLimitRecord(existing) && now - existing.windowStart < RATE_WINDOW_SECS * 1000;

  if (!isWindowOpen) {
    await kv.put(key, JSON.stringify({ count: 1, windowStart: now }), {
      expirationTtl: RATE_WINDOW_SECS,
    });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (existing.count >= limit) {
    const elapsed = (now - existing.windowStart) / 1000;
    const retryAfterSeconds = Math.max(1, Math.ceil(RATE_WINDOW_SECS - elapsed));
    return { allowed: false, retryAfterSeconds };
  }

  await kv.put(
    key,
    JSON.stringify({ count: existing.count + 1, windowStart: existing.windowStart }),
    { expirationTtl: RATE_WINDOW_SECS }
  );
  return { allowed: true, retryAfterSeconds: 0 };
}

const defaultTargetFetcher: TargetFetcher = {
  fetch: async (url: string) => {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'SimplyFPL-SpeedTest/1.0' },
      redirect: 'follow',
    });
    const body = await res.arrayBuffer();
    return { status: res.status, body };
  },
};

function rateLimitedResponse(retryAfterSeconds: number): Response {
  return new Response(JSON.stringify({ error: 'rate_limited', retryAfterSeconds }), {
    status: 429,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json',
      'Retry-After': String(retryAfterSeconds),
    },
  });
}

interface TimedFetch {
  durationMs: number;
  statusCode: number;
  bytesReceived: number;
}

async function timeTargetFetch(
  fetcher: TargetFetcher,
  targetUrl: string
): Promise<TimedFetch | Response> {
  const start = Date.now();
  try {
    const fetched = await fetcher.fetch(targetUrl);
    const durationMs = Date.now() - start;
    return { durationMs, statusCode: fetched.status, bytesReceived: fetched.body.byteLength };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return new Response(JSON.stringify({ error: 'fetch_failed', message }), {
      status: 502,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }
}

export async function handleVsTimedFetch(
  env: TimedFetchEnv,
  request: Request,
  fetcher: TargetFetcher = defaultTargetFetcher
): Promise<Response> {
  const reqUrl = new URL(request.url);
  const target = reqUrl.searchParams.get('target');

  if (!target || !isTargetKey(target)) {
    return new Response(JSON.stringify({ error: 'invalid ?target= — use simplyfpl or livefpl' }), {
      status: 400,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  const ip =
    request.headers.get('CF-Connecting-IP') ?? request.headers.get('X-Forwarded-For') ?? '0.0.0.0';
  const now = Date.now();

  const rateCheck = await checkRateLimit(env.FPL_CACHE, { ip, now });
  if (!rateCheck.allowed) {
    return rateLimitedResponse(rateCheck.retryAfterSeconds);
  }

  const resultKey = `${RESULT_KEY_PREFIX}${target}`;
  const recent = await env.FPL_CACHE.get(resultKey, 'json');
  if (isTimedFetchResult(recent)) return timedFetchResponse(recent);

  const targetUrl = VALID_TARGETS[target];
  const timed = await timeTargetFetch(fetcher, targetUrl);
  if (timed instanceof Response) return timed;

  const result: TimedFetchResult = {
    target,
    url: targetUrl,
    ...timed,
    timedAt: new Date(now).toISOString(),
  };

  await env.FPL_CACHE.put(resultKey, JSON.stringify(result), { expirationTtl: RESULT_TTL_SECS });

  return timedFetchResponse(result);
}
