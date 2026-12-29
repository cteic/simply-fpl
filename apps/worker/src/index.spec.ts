import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import worker, { type Env } from './index';
import {
  makeFakeRateLimitBindings,
  makeThrowingRateLimiter,
} from './test-support/fake-rate-limiter';

function makeKvNamespace(initial: Record<string, string> = {}): KVNamespace {
  const store = new Map(Object.entries(initial));
  return {
    get: vi.fn(async (key: string, type?: string) => {
      const raw = store.get(key);
      if (raw === undefined) return null;
      return type === 'json' ? JSON.parse(raw) : raw;
    }),
    getWithMetadata: vi.fn(async (key: string) => ({
      value: store.get(key) ?? null,
      metadata: null,
    })),
    put: vi.fn(async (key: string, value: string) => {
      store.set(key, value);
    }),
    delete: vi.fn(async (key: string) => {
      store.delete(key);
    }),
  } as unknown as KVNamespace;
}

function makeCtx(): ExecutionContext {
  return {
    waitUntil(): void {
      /* noop */
    },
    passThroughOnException(): void {
      /* noop */
    },
  } as unknown as ExecutionContext;
}

function makeBaseEnv(kv: KVNamespace): Env {
  return {
    FPL_CACHE: kv,
    FPL_BASE_URL: 'https://fpl.example/api',
  } as unknown as Env;
}

function makeEnv(kv: KVNamespace, limiters = makeFakeRateLimitBindings()): Env {
  return Object.assign(makeBaseEnv(kv), limiters);
}

const ORIGINAL_FETCH = globalThis.fetch;
const CLIENT_IP = '9.9.9.9';

function snapshotRequest(): Request {
  return new Request('https://worker.example/snapshot/entry/123', {
    headers: { 'CF-Connecting-IP': CLIENT_IP },
  });
}

describe('enforceRateLimit uses the per-route binding, not a shared one', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('/status enforces its limit of 10: rejects request 11', async () => {
    const kv = makeKvNamespace();
    const limiters = makeFakeRateLimitBindings();
    limiters.RL_STATUS.seed(`status:${CLIENT_IP}`, 10);
    const req = new Request('https://worker.example/status', {
      headers: { 'CF-Connecting-IP': CLIENT_IP },
    });

    globalThis.fetch = vi.fn(async () => new Response('{}', { status: 200 }));
    const env = makeEnv(kv, limiters);
    (env as Env & { LIVE_GW: unknown }).LIVE_GW = {
      idFromName: () => ({ toString: () => 'stub-id' }),
      get: () => null,
    } as unknown as DurableObjectNamespace;
    const res = await worker.fetch(req, env, makeCtx());

    expect(res.status).toBe(429);
    expect(res.headers.get('Retry-After')).not.toBeNull();
  });

  it('/status uses its own limit of 10: a count of 10 on the status binding is blocked', async () => {
    const kv = makeKvNamespace();
    const limiters = makeFakeRateLimitBindings();
    limiters.RL_STATUS.seed(`status:${CLIENT_IP}`, 10);
    const req = new Request('https://worker.example/status', {
      headers: { 'CF-Connecting-IP': CLIENT_IP },
    });

    globalThis.fetch = vi.fn(async () => new Response('{}', { status: 200 }));
    const env = makeEnv(kv, limiters);
    (env as Env & { LIVE_GW: unknown }).LIVE_GW = {
      idFromName: () => ({ toString: () => 'stub-id' }),
      get: () => null,
    } as unknown as DurableObjectNamespace;
    const res = await worker.fetch(req, env, makeCtx());

    expect(res.status).toBe(429);
  });

  it('/fpl/* enforces its limit of 120: a count of 30 is still allowed', async () => {
    const kv = makeKvNamespace();
    const limiters = makeFakeRateLimitBindings();
    limiters.RL_PUBLIC.seed(`public:${CLIENT_IP}`, 30);
    const req = new Request('https://worker.example/fpl/bootstrap-static/', {
      headers: { 'CF-Connecting-IP': CLIENT_IP },
    });

    globalThis.fetch = vi.fn(async () => new Response('{}', { status: 200 }));
    const res = await worker.fetch(req, makeEnv(kv, limiters), makeCtx());

    expect(res.status).not.toBe(429);
  });

  it('/fpl/* enforces its limit of 120: a count of 120 is blocked', async () => {
    const kv = makeKvNamespace();
    const limiters = makeFakeRateLimitBindings();
    limiters.RL_PUBLIC.seed(`public:${CLIENT_IP}`, 120);
    const req = new Request('https://worker.example/fpl/bootstrap-static/', {
      headers: { 'CF-Connecting-IP': CLIENT_IP },
    });

    globalThis.fetch = vi.fn(async () => new Response('{}', { status: 200 }));
    const res = await worker.fetch(req, makeEnv(kv, limiters), makeCtx());

    expect(res.status).toBe(429);
    expect(res.headers.get('Retry-After')).not.toBeNull();
  });

  it('/fpl/* and /status use different bindings (no cross-limit contamination)', async () => {
    const kv = makeKvNamespace();
    const limiters = makeFakeRateLimitBindings();
    limiters.RL_STATUS.seed(`status:${CLIENT_IP}`, 10);
    const req = new Request('https://worker.example/fpl/bootstrap-static/', {
      headers: { 'CF-Connecting-IP': CLIENT_IP },
    });

    globalThis.fetch = vi.fn(async () => new Response('{}', { status: 200 }));
    const res = await worker.fetch(req, makeEnv(kv, limiters), makeCtx());

    expect(res.status).not.toBe(429);
  });
});

describe('GET /snapshot/entry/:id rate limiting', () => {
  beforeEach(() => {
    globalThis.fetch = vi.fn(async () => {
      throw new Error('upstream unavailable');
    });
  });

  afterEach(() => {
    globalThis.fetch = ORIGINAL_FETCH;
    vi.restoreAllMocks();
  });

  it('returns 429 on request 31 from the same IP within a minute', async () => {
    const env = makeEnv(makeKvNamespace());

    for (let i = 0; i < 30; i += 1) {
      const allowed = await worker.fetch(snapshotRequest(), env, makeCtx());
      expect(allowed.status).not.toBe(429);
    }
    const res = await worker.fetch(snapshotRequest(), env, makeCtx());

    expect(res.status).toBe(429);
    expect(res.headers.get('Retry-After')).not.toBeNull();
  });

  it('does not share its window with the /fpl/* passthrough', async () => {
    const kv = makeKvNamespace();
    const limiters = makeFakeRateLimitBindings();
    limiters.RL_PUBLIC.seed(`public:${CLIENT_IP}`, 120);

    const res = await worker.fetch(snapshotRequest(), makeEnv(kv, limiters), makeCtx());

    expect(res.status).not.toBe(429);
  });

  it('lets requests under the limit through to the snapshot handler', async () => {
    const kv = makeKvNamespace();

    const res = await worker.fetch(snapshotRequest(), makeEnv(kv), makeCtx());

    expect(res.status).toBe(502);
  });
});

describe('GET /rival-profile/:id routing', () => {
  function rivalProfileRequest(path = '/rival-profile/123'): Request {
    return new Request(`https://worker.example${path}`, {
      headers: { 'CF-Connecting-IP': CLIENT_IP },
    });
  }

  beforeEach(() => {
    globalThis.fetch = vi.fn(async () => {
      throw new Error('upstream unavailable');
    });
  });

  afterEach(() => {
    globalThis.fetch = ORIGINAL_FETCH;
    vi.restoreAllMocks();
  });

  it('returns 429 once the per-ip window is exhausted', async () => {
    const kv = makeKvNamespace();
    const limiters = makeFakeRateLimitBindings();
    limiters.RL_PUBLIC.seed(`public:${CLIENT_IP}`, 120);

    const res = await worker.fetch(rivalProfileRequest(), makeEnv(kv, limiters), makeCtx());

    expect(res.status).toBe(429);
  });

  it('reaches the rival profile handler, which reports the bootstrap failure', async () => {
    const res = await worker.fetch(rivalProfileRequest(), makeEnv(makeKvNamespace()), makeCtx());

    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'bootstrap fetch failed' });
  });

  it('does not match a non-numeric entry id', async () => {
    const res = await worker.fetch(
      rivalProfileRequest('/rival-profile/abc'),
      makeEnv(makeKvNamespace()),
      makeCtx()
    );

    expect(res.status).toBe(404);
  });
});

describe('slim, league-summary and Frank weekly routes are rate limited at 60/min per IP', () => {
  const ROUTES_AT_60 = [
    '/fpl/prices',
    '/fpl/bootstrap-static-slim',
    '/fpl/fixtures-slim',
    '/fpl/leagues/314/summary',
    '/frank/weekly',
  ];

  function routeRequestFor(path: string): Request {
    return new Request(`https://worker.example${path}`, {
      headers: { 'CF-Connecting-IP': CLIENT_IP },
    });
  }

  function makeRouteEnv(): Env {
    return { ...makeEnv(makeKvNamespace()), FRANK_WEEKLY_CACHE: makeKvNamespace() };
  }

  beforeEach(() => {
    globalThis.fetch = vi.fn(async () => new Response('upstream down', { status: 503 }));
  });

  afterEach(() => {
    globalThis.fetch = ORIGINAL_FETCH;
    vi.restoreAllMocks();
  });

  it.each(ROUTES_AT_60)('%s allows 60 requests, then returns 429', async (path) => {
    const env = makeRouteEnv();

    for (let i = 0; i < 60; i += 1) {
      const allowed = await worker.fetch(routeRequestFor(path), env, makeCtx());
      expect(allowed.status).not.toBe(429);
    }
    const res = await worker.fetch(routeRequestFor(path), env, makeCtx());

    expect(res.status).toBe(429);
    expect(res.headers.get('Retry-After')).not.toBeNull();
    expect(await res.json()).toMatchObject({ error: 'rate_limited' });
  });

  it('keeps a separate window per route', async () => {
    const env = makeRouteEnv();

    for (let i = 0; i < 60; i += 1) {
      await worker.fetch(routeRequestFor('/fpl/prices'), env, makeCtx());
    }
    const blocked = await worker.fetch(routeRequestFor('/fpl/prices'), env, makeCtx());
    const other = await worker.fetch(routeRequestFor('/fpl/bootstrap-static-slim'), env, makeCtx());

    expect(blocked.status).toBe(429);
    expect(other.status).not.toBe(429);
  });

  function otherIpRequest(): Request {
    return new Request('https://worker.example/frank/weekly', {
      headers: { 'CF-Connecting-IP': '8.8.8.8' },
    });
  }

  it('counts each IP separately', async () => {
    const env = makeRouteEnv();

    for (let i = 0; i < 60; i += 1) {
      await worker.fetch(routeRequestFor('/frank/weekly'), env, makeCtx());
    }
    const firstIpBlocked = await worker.fetch(routeRequestFor('/frank/weekly'), env, makeCtx());
    expect(firstIpBlocked.status).toBe(429);

    for (let i = 0; i < 60; i += 1) {
      const allowed = await worker.fetch(otherIpRequest(), env, makeCtx());
      expect(allowed.status).not.toBe(429);
    }
    const otherIpBlocked = await worker.fetch(otherIpRequest(), env, makeCtx());

    expect(otherIpBlocked.status).toBe(429);
  });

  it.each(ROUTES_AT_60)('%s still answers when its rate limiter throws', async (path) => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const healthy = await worker.fetch(routeRequestFor(path), makeRouteEnv(), makeCtx());
    const env = makeRouteEnv();
    env.RL_SLIM = makeThrowingRateLimiter();
    env.RL_FRANK_WEEKLY = makeThrowingRateLimiter();

    const res = await worker.fetch(routeRequestFor(path), env, makeCtx());

    expect(res.status).toBe(healthy.status);
  });

  it('lets the snapshot route through when its rate limiter throws', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const env = makeRouteEnv();
    env.RL_SNAPSHOT = makeThrowingRateLimiter();

    const res = await worker.fetch(routeRequestFor('/snapshot/entry/123'), env, makeCtx());

    expect(res.status).not.toBe(429);
    expect(res.status).toBe(502);
  });
});

describe('news, rank curve, cohort and Frank ask-cache routes are rate limited at 120/min per IP', () => {
  const ROUTES_AT_120 = [
    '/news/teams',
    '/fpl/rank-curve',
    '/cohorts/gw12/aggregates.json',
    '/frank/ask-cache?key=frank:ask:0a1b2c3d:4e5f6a7b',
  ];

  function routeRequestFor(path: string): Request {
    return new Request(`https://worker.example${path}`, {
      headers: { 'CF-Connecting-IP': CLIENT_IP },
    });
  }

  function makeRouteEnv(): Env {
    return { ...makeEnv(makeKvNamespace()), FRANK_WEEKLY_CACHE: makeKvNamespace() };
  }

  beforeEach(() => {
    globalThis.fetch = vi.fn(async () => new Response('upstream down', { status: 503 }));
  });

  afterEach(() => {
    globalThis.fetch = ORIGINAL_FETCH;
    vi.restoreAllMocks();
  });

  it.each(ROUTES_AT_120)('%s allows 120 requests, then returns 429', async (path) => {
    const env = makeRouteEnv();

    for (let i = 0; i < 120; i += 1) {
      const allowed = await worker.fetch(routeRequestFor(path), env, makeCtx());
      expect(allowed.status).not.toBe(429);
    }
    const res = await worker.fetch(routeRequestFor(path), env, makeCtx());

    expect(res.status).toBe(429);
    expect(await res.json()).toMatchObject({ error: 'rate_limited' });
  });

  it('keeps each of these routes on its own counter, apart from the /fpl/* passthrough', async () => {
    const env = makeRouteEnv();

    for (let i = 0; i < 121; i += 1) {
      await worker.fetch(routeRequestFor('/fpl/rank-curve'), env, makeCtx());
    }
    const other = await worker.fetch(routeRequestFor('/news/teams'), env, makeCtx());
    const passthrough = await worker.fetch(routeRequestFor('/fpl/fixtures/'), env, makeCtx());

    expect(other.status).not.toBe(429);
    expect(passthrough.status).not.toBe(429);
  });
});
