import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect, vi } from 'vitest';

import { JITTER_WINDOW_S } from './cache-refresh';
import type { FplCache, FplProxyContext, FplProxyEnv, handleFplProxy } from './fpl-proxy';
import { makeFakeRateLimiter } from './test-support/fake-rate-limiter';

const T0_MS = Date.UTC(2026, 7, 15, 12, 0, 0);
const BOOTSTRAP_TTL_S = 3600;
const BOOTSTRAP_KEY = 'fpl:/bootstrap-static/';
const BOOTSTRAP_URL = 'https://worker.example/fpl/bootstrap-static/';
const LIVE_KEY = 'fpl:/event/5/live/';
const LIVE_URL = 'https://worker.example/fpl/event/5/live/';
const MARKER_PREFIX = 'refreshing:';

interface PutOptions {
  expirationTtl?: number;
  metadata?: unknown;
}

interface StoredEntry {
  value: string;
  expiresAtMs: number | null;
  metadata: unknown;
}

interface RecordedPut {
  key: string;
  atMs: number;
  options: PutOptions | undefined;
}

// An in-memory KV that expires keys against the test clock and keeps metadata,
// as KV does. `hideMarkers` stands in for eventual consistency: a refresh
// marker written by one isolate is not yet readable by the others.
class ExpiringKv implements FplCache {
  readonly puts: RecordedPut[] = [];
  metadataReads = 0;
  hideMarkers = false;
  private readonly store = new Map<string, StoredEntry>();

  private live(key: string): StoredEntry | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (entry.expiresAtMs !== null && entry.expiresAtMs <= Date.now()) {
      this.store.delete(key);
      return null;
    }
    return entry;
  }

  get(key: string, type: 'text'): Promise<string | null>;
  get(key: string, type: 'json'): Promise<unknown>;
  get(key: string, type: 'text' | 'json'): Promise<unknown> {
    if (this.hideMarkers && key.startsWith(MARKER_PREFIX)) return Promise.resolve(null);
    const entry = this.live(key);
    if (!entry) return Promise.resolve(null);
    if (type === 'text') return Promise.resolve(entry.value);
    const parsed: unknown = JSON.parse(entry.value);
    return Promise.resolve(parsed);
  }

  getWithMetadata(key: string): Promise<{ value: string | null; metadata: unknown }> {
    this.metadataReads += 1;
    const entry = this.live(key);
    return Promise.resolve({ value: entry?.value ?? null, metadata: entry?.metadata ?? null });
  }

  put(key: string, value: string, options?: PutOptions): Promise<void> {
    const atMs = Date.now();
    this.puts.push({ key, atMs, options });
    const ttl = options?.expirationTtl;
    this.store.set(key, {
      value,
      expiresAtMs: ttl === undefined ? null : atMs + ttl * 1000,
      metadata: options?.metadata ?? null,
    });
    return Promise.resolve();
  }

  putsFor(key: string): RecordedPut[] {
    return this.puts.filter((put) => put.key === key);
  }
}

interface Background {
  ctx: FplProxyContext;
  running(): number;
  flush(): Promise<void>;
}

function makeBackground(): Background {
  const pending = new Set<Promise<unknown>>();
  return {
    ctx: {
      waitUntil(promise: Promise<unknown>): void {
        pending.add(promise);
        void promise.finally(() => pending.delete(promise));
      },
    },
    running: () => pending.size,
    async flush(): Promise<void> {
      while (pending.size > 0) await Promise.all(pending);
    },
  };
}

interface ProxyModule {
  handleFplProxy: typeof handleFplProxy;
}

// A fresh module graph has its own in-memory refresh claims, as a new isolate does.
async function loadIsolate(): Promise<ProxyModule> {
  vi.resetModules();
  return import('./fpl-proxy');
}

// Lets background work that is not blocked on FPL run on.
async function settle(): Promise<void> {
  for (let i = 0; i < 5; i += 1) {
    await new Promise<void>((resolve) => {
      setImmediate(resolve);
    });
  }
}

function setClock(secondsAfterStart: number): void {
  vi.setSystemTime(T0_MS + secondsAfterStart * 1000);
}

function fetchedAtOf(body: string): number {
  const parsed: unknown = JSON.parse(body);
  if (
    typeof parsed === 'object' &&
    parsed !== null &&
    'fetchedAt' in parsed &&
    typeof parsed.fetchedAt === 'number'
  ) {
    return parsed.fetchedAt;
  }
  throw new Error(`body carries no fetchedAt: ${body}`);
}

const feature = await loadFeature('./cache-refresh.feature');

describeFeature(feature, ({ Scenario, BeforeEachScenario, AfterEachScenario }) => {
  let kv: ExpiringKv;
  let env: FplProxyEnv;
  let background: Background;
  let isolate: ProxyModule;
  let fplCalls: string[];
  let isFplFailing: () => boolean;
  let isFplSendingHtml: boolean;
  let releaseFpl: (() => void) | null;
  let fplGate: Promise<void> | null;
  let responses: Response[];

  BeforeEachScenario(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    setClock(0);
    kv = new ExpiringKv();
    env = {
      FPL_CACHE: kv,
      FPL_BASE_URL: 'https://fpl.test/api',
      RL_PUBLIC: makeFakeRateLimiter(1_000_000),
    };
    background = makeBackground();
    isolate = await loadIsolate();
    fplCalls = [];
    isFplFailing = () => false;
    isFplSendingHtml = false;
    releaseFpl = null;
    fplGate = null;
    responses = [];
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async (input) => {
        fplCalls.push(String(input));
        const version = fplCalls.length;
        const fetchedAt = Date.now();
        if (fplGate) await fplGate;
        if (isFplFailing()) return new Response('unavailable', { status: 503 });
        if (isFplSendingHtml) return new Response('<html>maintenance</html>');
        return new Response(JSON.stringify({ version, fetchedAt }));
      })
    );
  });

  AfterEachScenario(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  function holdFpl(): void {
    fplGate = new Promise<void>((resolve) => {
      releaseFpl = resolve;
    });
  }

  async function letFplAnswer(): Promise<void> {
    releaseFpl?.();
    fplGate = null;
    await background.flush();
  }

  function request(module: ProxyModule, url: string): Promise<Response> {
    return module.handleFplProxy(env, background.ctx, { url: new URL(url), clientIp: '9.9.9.9' });
  }

  async function burst(module: ProxyModule, count: number): Promise<void> {
    const batch = await Promise.all(
      Array.from({ length: count }, () => request(module, BOOTSTRAP_URL))
    );
    responses.push(...batch);
    await settle();
  }

  async function fillBootstrap(): Promise<void> {
    const first = await request(isolate, BOOTSTRAP_URL);
    expect(first.headers.get('X-Cache')).toBe('MISS');
    await background.flush();
    expect(fplCalls).toHaveLength(1);
  }

  // FPL is held until every isolate has been hit, so the first refresh cannot
  // finish and rewrite the key before the others read it.
  async function burstAcrossIsolates(isolates: number, perIsolate: number): Promise<void> {
    setClock(BOOTSTRAP_TTL_S - 20);
    holdFpl();
    for (let i = 0; i < isolates; i += 1) {
      await burst(await loadIsolate(), perIsolate);
    }
    await letFplAnswer();
  }

  Scenario(
    'bootstrap-static crosses its one hour expiry with one FPL request',
    ({ Given, When, And, Then }) => {
      Given('bootstrap-static was cached by a first request', fillBootstrap);

      When('200 requests arrive together 20 seconds before it expires', async () => {
        setClock(BOOTSTRAP_TTL_S - 20);
        holdFpl();
        await burst(isolate, 200);
      });

      And('200 more arrive 10 seconds later while that refresh is still running', async () => {
        setClock(BOOTSTRAP_TTL_S - 10);
        expect(background.running()).toBe(1);
        await burst(isolate, 200);
      });

      And('the refresh finishes', letFplAnswer);

      And('200 more arrive 1 second after the original expiry', async () => {
        setClock(BOOTSTRAP_TTL_S + 1);
        await burst(isolate, 200);
      });

      Then('all 600 responses are cache hits', () => {
        expect(responses).toHaveLength(600);
        const misses = responses.filter((response) => response.headers.get('X-Cache') !== 'HIT');
        expect(misses).toHaveLength(0);
      });

      And('FPL was called once after the first fill', () => {
        expect(fplCalls).toHaveLength(2);
      });
    }
  );

  Scenario(
    'isolates that see the refresh marker share one FPL request',
    ({ Given, When, Then }) => {
      Given('bootstrap-static was cached by a first request', fillBootstrap);

      When('50 requests reach each of 3 isolates 20 seconds before it expires', async () => {
        await burstAcrossIsolates(3, 50);
      });

      Then('FPL was called once after the first fill', () => {
        expect(responses).toHaveLength(150);
        expect(fplCalls).toHaveLength(2);
      });
    }
  );

  Scenario(
    'isolates that cannot see the marker make one FPL request each',
    ({ Given, And, When, Then }) => {
      Given('bootstrap-static was cached by a first request', fillBootstrap);

      And('the refresh marker is not yet visible to other isolates', () => {
        kv.hideMarkers = true;
      });

      When('50 requests reach each of 3 isolates 20 seconds before it expires', async () => {
        await burstAcrossIsolates(3, 50);
      });

      Then('FPL was called 3 times after the first fill', () => {
        expect(responses).toHaveLength(150);
        expect(fplCalls).toHaveLength(4);
      });
    }
  );

  Scenario(
    'a cached value is never served past its TTL plus the refresh window',
    ({ Given, And, When, Then }) => {
      const ages: number[] = [];
      let errors = 0;

      Given('FPL stamps each bootstrap-static body with the time it was fetched', () => {
        expect(fplCalls).toHaveLength(0);
      });

      And('FPL fails for 20 minutes around the first expiry', () => {
        isFplFailing = () => {
          const elapsedS = (Date.now() - T0_MS) / 1000;
          return elapsedS >= BOOTSTRAP_TTL_S - 600 && elapsedS < BOOTSTRAP_TTL_S + 600;
        };
      });

      When('a request arrives every 7 seconds for 3 hours', async () => {
        for (let elapsedS = 0; elapsedS <= 3 * 3600; elapsedS += 7) {
          setClock(elapsedS);
          const response = await request(isolate, BOOTSTRAP_URL);
          if (response.ok) {
            ages.push(Date.now() - fetchedAtOf(await response.text()));
          } else {
            errors += 1;
          }
          await background.flush();
        }
      });

      Then('no served body is older than the TTL plus the refresh window', () => {
        expect(ages.length).toBeGreaterThan(1000);
        expect(errors).toBeGreaterThan(0);
        expect(Math.max(...ages)).toBeLessThanOrEqual((BOOTSTRAP_TTL_S + JITTER_WINDOW_S) * 1000);
        expect(Math.max(...ages)).toBeLessThan(BOOTSTRAP_TTL_S * 1000);
      });

      And('every cache write for the key expires one TTL after it was written', () => {
        const writes = kv.putsFor(BOOTSTRAP_KEY);
        expect(writes.length).toBeGreaterThan(2);
        for (const write of writes) {
          expect(write.options).toEqual({
            expirationTtl: BOOTSTRAP_TTL_S,
            metadata: { expiresAt: write.atMs / 1000 + BOOTSTRAP_TTL_S },
          });
        }
      });
    }
  );

  Scenario(
    'the response does not wait for the background refresh',
    ({ Given, When, Then, And }) => {
      let response: Response | null = null;

      Given('bootstrap-static was cached by a first request', fillBootstrap);

      When('a request arrives 20 seconds before it expires and FPL is slow to answer', async () => {
        setClock(BOOTSTRAP_TTL_S - 20);
        holdFpl();
        response = await request(isolate, BOOTSTRAP_URL);
        await settle();
      });

      Then('the response is a cache hit with the cached body', async () => {
        expect(response?.headers.get('X-Cache')).toBe('HIT');
        expect(await response?.text()).toBe(JSON.stringify({ version: 1, fetchedAt: T0_MS }));
      });

      And('the refresh was handed to waitUntil and is still running', async () => {
        expect(background.running()).toBe(1);
        expect(fplCalls).toHaveLength(2);
        expect(await kv.get(BOOTSTRAP_KEY, 'text')).toBe(
          JSON.stringify({ version: 1, fetchedAt: T0_MS })
        );
      });

      And('once FPL answers the key holds the new body', async () => {
        await letFplAnswer();
        expect(background.running()).toBe(0);
        const next = await request(isolate, BOOTSTRAP_URL);
        expect(next.headers.get('X-Cache')).toBe('HIT');
        expect(await next.text()).toBe(
          JSON.stringify({ version: 2, fetchedAt: T0_MS + (BOOTSTRAP_TTL_S - 20) * 1000 })
        );
      });
    }
  );

  Scenario(
    'a refresh that FPL answers with a body that is not JSON keeps the cached value',
    ({ Given, And, When, Then }) => {
      let response: Response | null = null;

      Given('bootstrap-static was cached by a first request', fillBootstrap);

      And('FPL answers the next request with a page that is not JSON', () => {
        isFplSendingHtml = true;
      });

      When('a request arrives 20 seconds before it expires', async () => {
        setClock(BOOTSTRAP_TTL_S - 20);
        response = await request(isolate, BOOTSTRAP_URL);
        await background.flush();
      });

      Then('it is a cache hit and the refresh called FPL once', () => {
        expect(response?.headers.get('X-Cache')).toBe('HIT');
        expect(fplCalls).toHaveLength(2);
      });

      And('the key still holds the first body with its original expiry', async () => {
        expect(await kv.get(BOOTSTRAP_KEY, 'text')).toBe(
          JSON.stringify({ version: 1, fetchedAt: T0_MS })
        );
        expect(kv.putsFor(BOOTSTRAP_KEY)).toHaveLength(1);
      });
    }
  );

  Scenario(
    'live gameweek data keeps its 60 second cache and gets no early refresh',
    ({ Given, When, Then, And }) => {
      let response: Response | null = null;

      Given('the live gameweek data was cached by a first request', async () => {
        const first = await request(isolate, LIVE_URL);
        expect(first.headers.get('X-Cache')).toBe('MISS');
        await background.flush();
      });

      When('a request arrives 45 seconds later', async () => {
        setClock(45);
        response = await request(isolate, LIVE_URL);
        await settle();
      });

      Then('it is a cache hit and FPL is not called again', () => {
        expect(response?.headers.get('X-Cache')).toBe('HIT');
        expect(fplCalls).toHaveLength(1);
        expect(background.running()).toBe(0);
        expect(kv.metadataReads).toBe(0);
      });

      And('the live key was written with a 60 second expiry and no expiry record', () => {
        expect(kv.puts).toEqual([{ key: LIVE_KEY, atMs: T0_MS, options: { expirationTtl: 60 } }]);
      });

      And('a request 60 seconds after the first is served fresh from FPL', async () => {
        setClock(60);
        const fresh = await request(isolate, LIVE_URL);
        expect(fresh.headers.get('X-Cache')).toBe('MISS');
        expect(fetchedAtOf(await fresh.text())).toBe(T0_MS + 60_000);
      });
    }
  );

  Scenario(
    'a value written without an expiry record gets no early refresh',
    ({ Given, When, Then }) => {
      let response: Response | null = null;

      Given('bootstrap-static was written to the cache without an expiry record', async () => {
        await kv.put(BOOTSTRAP_KEY, '{"version":0}', { expirationTtl: BOOTSTRAP_TTL_S });
      });

      When('a request arrives 20 seconds before it expires', async () => {
        setClock(BOOTSTRAP_TTL_S - 20);
        response = await request(isolate, BOOTSTRAP_URL);
        await settle();
      });

      Then('it is a cache hit and FPL is not called', async () => {
        expect(response?.headers.get('X-Cache')).toBe('HIT');
        expect(await response?.text()).toBe('{"version":0}');
        expect(fplCalls).toHaveLength(0);
        expect(background.running()).toBe(0);
      });
    }
  );
});
