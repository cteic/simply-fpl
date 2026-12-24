import { cachePutOptions } from './cache-refresh';

/** The two KV calls this handler makes. `KVNamespace` satisfies it. */
export interface RivalProfileStore {
  get(key: string): Promise<string | null>;
  put(
    key: string,
    value: string,
    options?: { expirationTtl?: number; metadata?: unknown }
  ): Promise<void>;
}

export interface RivalProfileEnv {
  FPL_CACHE: RivalProfileStore;
  FPL_BASE_URL: string;
}

export type RivalProfileContext = Pick<ExecutionContext, 'waitUntil'>;

export interface Deps {
  env: RivalProfileEnv;
  ctx: RivalProfileContext;
  /** Counts calls that reached FPL, so the response can report HIT or MISS. */
  upstream: { calls: number };
}

export interface Source<T> {
  cacheKey: string;
  path: string;
  ttl: number;
  guard: (value: unknown) => value is T;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function parseJson(text: string): unknown {
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed;
  } catch {
    return null;
  }
}

/** Why a read gave no value: FPL has no such resource, or FPL could not be read. */
export type ReadResult<T> = { kind: 'ok'; value: T } | { kind: 'missing' } | { kind: 'failed' };

async function fetchUpstreamResult(deps: Deps, path: string): Promise<ReadResult<string>> {
  deps.upstream.calls += 1;
  const res = await fetch(`${deps.env.FPL_BASE_URL}${path}`, {
    headers: { 'User-Agent': 'SimplyFPL/1.0', Accept: 'application/json' },
  }).catch(() => null);
  if (res?.status === 404) return { kind: 'missing' };
  if (!res?.ok) return { kind: 'failed' };
  const text = await res.text().catch(() => null);
  return text === null ? { kind: 'failed' } : { kind: 'ok', value: text };
}

export async function fetchUpstream(deps: Deps, path: string): Promise<string | null> {
  const result = await fetchUpstreamResult(deps, path);
  return result.kind === 'ok' ? result.value : null;
}

/**
 * Read through KV, falling back to FPL. A 404 from FPL is `missing`. Any other
 * failure, a malformed body included, is `failed`.
 */
export async function readCachedResult<T>(deps: Deps, source: Source<T>): Promise<ReadResult<T>> {
  const cached = await deps.env.FPL_CACHE.get(source.cacheKey);
  if (cached !== null) {
    const parsed = parseJson(cached);
    if (source.guard(parsed)) return { kind: 'ok', value: parsed };
  }
  const upstream = await fetchUpstreamResult(deps, source.path);
  if (upstream.kind !== 'ok') return upstream;
  const parsed = parseJson(upstream.value);
  if (!source.guard(parsed)) return { kind: 'failed' };
  deps.ctx.waitUntil(
    deps.env.FPL_CACHE.put(source.cacheKey, upstream.value, cachePutOptions(source.ttl)).catch(
      () => undefined
    )
  );
  return { kind: 'ok', value: parsed };
}

/** Read through KV, falling back to FPL. Null when neither gives a valid body. */
export async function readCached<T>(deps: Deps, source: Source<T>): Promise<T | null> {
  const result = await readCachedResult(deps, source);
  return result.kind === 'ok' ? result.value : null;
}

export function passthroughSource<T>(
  path: string,
  ttl: number,
  guard: (value: unknown) => value is T
): Source<T> {
  return { cacheKey: `fpl:${path}`, path, ttl, guard };
}
