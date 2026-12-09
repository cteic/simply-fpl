/** The two KV calls this handler makes. `KVNamespace` satisfies it. */
export interface RivalProfileStore {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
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

export async function fetchUpstream(deps: Deps, path: string): Promise<string | null> {
  deps.upstream.calls += 1;
  const res = await fetch(`${deps.env.FPL_BASE_URL}${path}`, {
    headers: { 'User-Agent': 'SimplyFPL/1.0', Accept: 'application/json' },
  }).catch(() => null);
  if (!res?.ok) return null;
  return res.text().catch(() => null);
}

/** Read through KV, falling back to FPL. Null when neither gives a valid body. */
export async function readCached<T>(deps: Deps, source: Source<T>): Promise<T | null> {
  const cached = await deps.env.FPL_CACHE.get(source.cacheKey);
  if (cached !== null) {
    const parsed = parseJson(cached);
    if (source.guard(parsed)) return parsed;
  }
  const text = await fetchUpstream(deps, source.path);
  if (text === null) return null;
  const parsed = parseJson(text);
  if (!source.guard(parsed)) return null;
  deps.ctx.waitUntil(
    deps.env.FPL_CACHE.put(source.cacheKey, text, { expirationTtl: source.ttl }).catch(
      () => undefined
    )
  );
  return parsed;
}

export function passthroughSource<T>(
  path: string,
  ttl: number,
  guard: (value: unknown) => value is T
): Source<T> {
  return { cacheKey: `fpl:${path}`, path, ttl, guard };
}
