// Early refresh for the FPL proxy cache. When a key expires under load, every
// request in flight misses at once and each one calls FPL. A hit that lands in
// the last JITTER_WINDOW_S of a key's life is served as usual and starts one
// background refetch, so the key is rewritten before it expires.
//
// KV does not report a key's expiry on read. The write stores it as metadata,
// and a value written without that metadata is served with no early refresh.

/** A hit this close to a key's expiry starts a background refetch. */
export const JITTER_WINDOW_S = 30;

// Shorter-lived keys keep the plain read: KV cannot hold the marker below for
// less than 60 s, which is the whole life of the picks and live keys, and a
// 30 s window would refetch a 60 s key twice as often.
const EARLY_REFRESH_MIN_TTL_S = 300;

// The shortest expiry KV accepts.
const REFRESH_MARKER_TTL_S = 60;
const REFRESH_MARKER_PREFIX = 'refreshing:';
const MAX_LOCAL_CLAIMS = 1000;

const UPSTREAM_HEADERS = { 'User-Agent': 'SimplyFPL/1.0', Accept: 'application/json' };

interface ExpiryMetadata {
  expiresAt: number;
}

interface CachePutOptions {
  expirationTtl: number;
  metadata?: ExpiryMetadata;
}

export interface RefreshKv {
  get(key: string, type: 'text'): Promise<string | null>;
  getWithMetadata(key: string, type: 'text'): Promise<{ value: string | null; metadata: unknown }>;
  put(
    key: string,
    value: string,
    options?: { expirationTtl?: number; metadata?: unknown }
  ): Promise<void>;
}

export type RefreshContext = Pick<ExecutionContext, 'waitUntil'>;

export interface RefreshTarget {
  cacheKey: string;
  upstreamUrl: string;
  ttl: number;
}

function isExpiryMetadata(value: unknown): value is ExpiryMetadata {
  return (
    typeof value === 'object' &&
    value !== null &&
    'expiresAt' in value &&
    typeof value.expiresAt === 'number'
  );
}

function isJsonText(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

/** Put options for an FPL cache key: the TTL, plus the expiry a later read needs. */
export function cachePutOptions(ttl: number): CachePutOptions {
  if (ttl < EARLY_REFRESH_MIN_TTL_S) return { expirationTtl: ttl };
  return { expirationTtl: ttl, metadata: { expiresAt: Math.floor(Date.now() / 1000) + ttl } };
}

// One isolate starts at most one refresh per key per marker period. The claim
// is taken before any await, so requests that arrive together cannot all pass.
const localClaims = new Map<string, number>();

function claimLocally(cacheKey: string, nowMs: number): boolean {
  const heldUntil = localClaims.get(cacheKey);
  if (heldUntil !== undefined && heldUntil > nowMs) return false;
  if (localClaims.size >= MAX_LOCAL_CLAIMS) {
    for (const [key, until] of localClaims) {
      if (until <= nowMs) localClaims.delete(key);
    }
    if (localClaims.size >= MAX_LOCAL_CLAIMS) return false;
  }
  localClaims.set(cacheKey, nowMs + REFRESH_MARKER_TTL_S * 1000);
  return true;
}

// The KV marker tells other isolates a refresh has started. KV is eventually
// consistent and the read-then-write is not atomic, so an isolate that reads
// before the marker is visible to it refetches too. The bound is one refetch
// per isolate per key, and one in total once the marker is visible.
async function refreshEarly(
  kv: RefreshKv,
  { cacheKey, upstreamUrl, ttl }: RefreshTarget
): Promise<void> {
  const markerKey = `${REFRESH_MARKER_PREFIX}${cacheKey}`;
  const marker = await kv.get(markerKey, 'text').catch(() => null);
  if (marker !== null) return;
  await kv.put(markerKey, '1', { expirationTtl: REFRESH_MARKER_TTL_S }).catch(() => undefined);
  const upstream = await fetch(upstreamUrl, { headers: UPSTREAM_HEADERS }).catch(() => null);
  if (!upstream?.ok) return;
  const body = await upstream.text();
  if (!isJsonText(body)) return;
  await kv.put(cacheKey, body, cachePutOptions(ttl)).catch(() => undefined);
}

/**
 * Read an FPL cache key as text. A hit inside the refresh window also starts a
 * background refetch through `ctx.waitUntil`; the caller gets the cached value
 * without waiting for it.
 */
export async function readWithEarlyRefresh(
  kv: RefreshKv,
  ctx: RefreshContext,
  target: RefreshTarget
): Promise<string | null> {
  if (target.ttl < EARLY_REFRESH_MIN_TTL_S) return kv.get(target.cacheKey, 'text');
  const { value, metadata } = await kv.getWithMetadata(target.cacheKey, 'text');
  if (value === null || !isExpiryMetadata(metadata)) return value;
  const nowMs = Date.now();
  const remainingSeconds = metadata.expiresAt - nowMs / 1000;
  if (remainingSeconds < JITTER_WINDOW_S && claimLocally(target.cacheKey, nowMs)) {
    ctx.waitUntil(refreshEarly(kv, target).catch(() => undefined));
  }
  return value;
}
