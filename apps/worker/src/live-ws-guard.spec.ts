import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect, vi } from 'vitest';

import { GW38_CAPTURE_CRON } from './gw38-capture';
import worker, { type Env } from './index';
import { LiveGwDO } from './live-gw-do';
import { LIVE_INTERNAL_SECRET_HEADER } from './live-gw/guard';
import { RATE_LIMITS, rateLimitKey } from './rate-limit';
import { makeFakeRateLimitBindings } from './test-support/fake-rate-limiter';

const TEST_SECRET = 'test-internal-secret';
const CLIENT_IP = '203.0.113.7';
const WORKER_ORIGIN = 'https://worker.example';

interface FakeStorage {
  data: Map<string, unknown>;
  alarm: number | null;
  get(key: string): Promise<unknown>;
  put(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
  getAlarm(): Promise<number | null>;
  setAlarm(when: number): Promise<void>;
}

function createFakeStorage(): FakeStorage {
  const storage: FakeStorage = {
    data: new Map(),
    alarm: null,
    async get(key: string): Promise<unknown> {
      return storage.data.get(key);
    },
    async put(key: string, value: unknown): Promise<void> {
      storage.data.set(key, value);
    },
    async delete(key: string): Promise<void> {
      storage.data.delete(key);
    },
    async getAlarm(): Promise<number | null> {
      return storage.alarm;
    },
    async setAlarm(when: number): Promise<void> {
      storage.alarm = when;
    },
  };
  return storage;
}

function makeKvNamespace(initial: Record<string, string> = {}): KVNamespace {
  const store = new Map(Object.entries(initial));
  return {
    get: vi.fn(async (key: string, type?: string) => {
      const raw = store.get(key);
      if (raw === undefined) return null;
      return type === 'json' ? JSON.parse(raw) : raw;
    }),
    put: vi.fn(async (key: string, value: string) => {
      store.set(key, value);
    }),
    delete: vi.fn(async (key: string) => {
      store.delete(key);
    }),
  } as unknown as KVNamespace;
}

interface DoCall {
  name: string;
  url: string;
  headers: Headers;
}

interface RouterHarness {
  env: Env;
  calls: DoCall[];
}

function makeRouterHarness(
  limiters = makeFakeRateLimitBindings(),
  cache: Record<string, string> = {}
): RouterHarness {
  const calls: DoCall[] = [];
  const liveGw = {
    idFromName: (name: string) => ({ name }),
    get: (id: { name: string }) => ({
      fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
        const request = input instanceof Request ? input : new Request(String(input), init);
        calls.push({ name: id.name, url: request.url, headers: request.headers });
        return new Response('forwarded', { status: 200 });
      },
    }),
  };
  const env = {
    FPL_CACHE: makeKvNamespace(cache),
    ...limiters,
    FPL_BASE_URL: 'https://fpl.example/api',
    LIVE_GW: liveGw,
    LIVE_INTERNAL_SECRET: TEST_SECRET,
  } as unknown as Env;
  return { env, calls };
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

function liveRequest(query: string, headers: Record<string, string> = {}): Request {
  return new Request(`${WORKER_ORIGIN}/live/ws?${query}`, {
    headers: { 'CF-Connecting-IP': CLIENT_IP, ...headers },
  });
}

const UPGRADE = { Upgrade: 'websocket' };

function bootstrapWithCurrentGameweek(current: number): Record<string, string> {
  return {
    'fpl:/bootstrap-static/': JSON.stringify({
      events: [current - 1, current, current + 1].map((id) => ({
        id,
        is_current: id === current,
        finished: id <= current,
      })),
    }),
  };
}

interface DoHarness {
  storage: FakeStorage;
  sockets: { accepted: number };
  doInstance: LiveGwDO;
}

function makeDoHarness(secret: string | undefined): DoHarness {
  const storage = createFakeStorage();
  const sockets = { accepted: 0 };
  const fakeState = {
    storage,
    getWebSockets: () => [],
    acceptWebSocket: () => {
      sockets.accepted += 1;
    },
  } as unknown as DurableObjectState;
  const doInstance = new LiveGwDO(fakeState, {
    FPL_BASE_URL: 'https://fpl.example/api',
    FPL_CACHE: makeKvNamespace(),
    ...(secret === undefined ? {} : { LIVE_INTERNAL_SECRET: secret }),
  });
  return { storage, sockets, doInstance };
}

function captureTickRequest(gw: string, secret: string | null): Request {
  const headers: Record<string, string> = {};
  if (secret !== null) headers[LIVE_INTERNAL_SECRET_HEADER] = secret;
  return new Request(`https://capture.internal/live/ws?gw=${gw}&capture-tick=1`, { headers });
}

async function fetchUpgradeOnDo(harness: DoHarness, request: Request): Promise<void> {
  // Node has no WebSocketPair and refuses a 101 Response. Polyfill the pair
  // and ignore the RangeError: the DO has finished its work by then.
  Object.defineProperty(globalThis, 'WebSocketPair', {
    configurable: true,
    value: function WebSocketPair() {
      const fake = { send: () => {}, close: () => {} };
      return { 0: fake, 1: fake };
    },
  });
  try {
    await harness.doInstance.fetch(request);
  } catch (err) {
    if (err instanceof RangeError) return;
    throw err;
  }
}

const feature = await loadFeature('./live-ws-guard.feature');

describeFeature(feature, ({ Scenario, AfterEachScenario }) => {
  let router: RouterHarness;
  let doHarness: DoHarness;
  let response: Response;
  let responses: Response[] = [];

  AfterEachScenario(() => {
    vi.restoreAllMocks();
    responses = [];
  });

  function expectNoDoAddressed(): void {
    expect(router.calls).toHaveLength(0);
  }

  function expectNoPoll(): void {
    expect(doHarness.storage.alarm).toBeNull();
    expect(doHarness.storage.data.has('gw')).toBe(false);
  }

  Scenario('A gameweek outside the season is refused', ({ When, Then, And }) => {
    When(
      'a client opens a live socket with each gw of "0", "39", "01", "1e1" and "abc"',
      async () => {
        router = makeRouterHarness();
        for (const gw of ['0', '39', '01', '1e1', 'abc']) {
          responses.push(
            await worker.fetch(liveRequest(`gw=${gw}`, UPGRADE), router.env, makeCtx())
          );
        }
      }
    );
    Then('every response status is 400', () => {
      expect(responses.map((r) => r.status)).toEqual([400, 400, 400, 400, 400]);
    });
    And('no live DO is addressed', expectNoDoAddressed);
  });

  Scenario('The normal WebSocket path reaches the gameweek DO', ({ When, Then }) => {
    When('a client opens a live socket with gw "12"', async () => {
      router = makeRouterHarness();
      response = await worker.fetch(liveRequest('gw=12', UPGRADE), router.env, makeCtx());
    });
    Then('the request is forwarded to the DO named "gw:12"', () => {
      expect(response.status).toBe(200);
      expect(router.calls.map((c) => c.name)).toEqual(['gw:12']);
    });
  });

  Scenario(
    'A WebSocket upgrade to the DO still starts the live poll',
    ({ Given, When, Then, And }) => {
      Given('a live DO with the internal secret configured', () => {
        doHarness = makeDoHarness(TEST_SECRET);
      });
      When(
        'the DO receives a WebSocket upgrade for gw "12" from "https://simplyfpl.com"',
        async () => {
          await fetchUpgradeOnDo(
            doHarness,
            new Request('https://do.example/live/ws?gw=12', {
              headers: { Upgrade: 'websocket', Origin: 'https://simplyfpl.com' },
            })
          );
        }
      );
      Then('the socket is accepted', () => {
        expect(doHarness.sockets.accepted).toBe(1);
      });
      And('the DO has an alarm and stored gameweek 12', () => {
        expect(doHarness.storage.alarm).not.toBeNull();
        expect(doHarness.storage.data.get('gw')).toBe(12);
      });
    }
  );

  Scenario(
    'A request without a WebSocket upgrade is refused before the DO',
    ({ When, Then, And }) => {
      When('a client sends a plain GET to the live socket with gw "12"', async () => {
        router = makeRouterHarness();
        response = await worker.fetch(liveRequest('gw=12'), router.env, makeCtx());
      });
      Then('the response status is 426', () => {
        expect(response.status).toBe(426);
      });
      And('no live DO is addressed', expectNoDoAddressed);
    }
  );

  Scenario(
    'A capture tick through the public route without the secret is refused',
    ({ When, Then, And }) => {
      When('a client requests a capture tick for gw "38" without the secret', async () => {
        router = makeRouterHarness();
        response = await worker.fetch(liveRequest('gw=38&capture-tick=1'), router.env, makeCtx());
      });
      Then('the response status is 403', () => {
        expect(response.status).toBe(403);
      });
      And('no live DO is addressed', expectNoDoAddressed);
    }
  );

  Scenario(
    'A capture tick sent straight to the DO without the secret starts no poll',
    ({ Given, When, Then, And }) => {
      Given('a live DO with the internal secret configured', () => {
        doHarness = makeDoHarness(TEST_SECRET);
      });
      When('the DO receives a capture tick for gw "38" without the secret', async () => {
        response = await doHarness.doInstance.fetch(captureTickRequest('38', null));
      });
      Then('the response status is 403', () => {
        expect(response.status).toBe(403);
      });
      And('the DO has no alarm and no stored gameweek', expectNoPoll);
    }
  );

  Scenario('A capture tick with the wrong secret starts no poll', ({ Given, When, Then, And }) => {
    Given('a live DO with the internal secret configured', () => {
      doHarness = makeDoHarness(TEST_SECRET);
    });
    When('the DO receives a capture tick for gw "38" with secret "wrong-value"', async () => {
      response = await doHarness.doInstance.fetch(captureTickRequest('38', 'wrong-value'));
    });
    Then('the response status is 403', () => {
      expect(response.status).toBe(403);
    });
    And('the DO has no alarm and no stored gameweek', expectNoPoll);
  });

  Scenario(
    'A capture tick is refused when no secret is configured',
    ({ Given, When, Then, And }) => {
      Given('a live DO without the internal secret configured', () => {
        doHarness = makeDoHarness(undefined);
      });
      When('the DO receives a capture tick for gw "38" with secret "anything"', async () => {
        response = await doHarness.doInstance.fetch(captureTickRequest('38', 'anything'));
      });
      Then('the response status is 403', () => {
        expect(response.status).toBe(403);
      });
      And('the DO has no alarm and no stored gameweek', expectNoPoll);
    }
  );

  Scenario(
    'The scheduled capture tick with the secret starts the poll',
    ({ Given, When, Then, And }) => {
      Given('a live DO with the internal secret configured', () => {
        doHarness = makeDoHarness(TEST_SECRET);
      });
      When('the DO receives a capture tick for gw "38" with the configured secret', async () => {
        response = await doHarness.doInstance.fetch(captureTickRequest('38', TEST_SECRET));
      });
      Then('the response status is 200', () => {
        expect(response.status).toBe(200);
      });
      And('the DO has an alarm and stored gameweek 38', () => {
        expect(doHarness.storage.alarm).not.toBeNull();
        expect(doHarness.storage.data.get('gw')).toBe(38);
      });
    }
  );

  Scenario('The scheduled handler sends the internal secret', ({ When, Then }) => {
    When('the gw38 capture cron fires inside the capture window', async () => {
      router = makeRouterHarness();
      const event = {
        cron: GW38_CAPTURE_CRON,
        scheduledTime: Date.parse('2026-05-24T15:00:00.000Z'),
      } as unknown as ScheduledEvent;
      await worker.scheduled(event, router.env, makeCtx());
    });
    Then('the DO named "gw:38" receives a capture tick carrying the internal secret', () => {
      expect(router.calls).toHaveLength(1);
      const call = router.calls[0];
      expect(call?.name).toBe('gw:38');
      expect(call?.url).toContain('capture-tick=1');
      expect(call?.headers.get(LIVE_INTERNAL_SECRET_HEADER)).toBe(TEST_SECRET);
    });
  });

  Scenario('Replay without the secret is refused', ({ When, Then, And }) => {
    When(
      'a client opens a replay socket for "gw36-test" at speed "10" without the secret',
      async () => {
        router = makeRouterHarness();
        response = await worker.fetch(
          liveRequest('gw=36&replay=gw36-test&speed=10', UPGRADE),
          router.env,
          makeCtx()
        );
      }
    );
    Then('the response status is 403', () => {
      expect(response.status).toBe(403);
    });
    And('no live DO is addressed', expectNoDoAddressed);
  });

  Scenario('Replay with the secret reaches its own DO', ({ When, Then }) => {
    When(
      'a client opens a replay socket for "gw36-test" at speed "10" with the secret',
      async () => {
        router = makeRouterHarness();
        response = await worker.fetch(
          liveRequest('gw=36&replay=gw36-test&speed=10', {
            ...UPGRADE,
            [LIVE_INTERNAL_SECRET_HEADER]: TEST_SECRET,
          }),
          router.env,
          makeCtx()
        );
      }
    );
    Then('the request is forwarded to the DO named "replay:gw36-test:36:10"', () => {
      expect(response.status).toBe(200);
      expect(router.calls.map((c) => c.name)).toEqual(['replay:gw36-test:36:10']);
    });
  });

  Scenario('Replay with the secret still needs an allowed speed', ({ When, Then, And }) => {
    When(
      'a client opens a replay socket for "gw36-test" at speed "7" with the secret',
      async () => {
        router = makeRouterHarness();
        response = await worker.fetch(
          liveRequest('gw=36&replay=gw36-test&speed=7', {
            ...UPGRADE,
            [LIVE_INTERNAL_SECRET_HEADER]: TEST_SECRET,
          }),
          router.env,
          makeCtx()
        );
      }
    );
    Then('the response status is 400', () => {
      expect(response.status).toBe(400);
    });
    And('no live DO is addressed', expectNoDoAddressed);
  });

  Scenario('Replay with the secret still needs a valid recording id', ({ When, Then, And }) => {
    When('a client opens a replay socket for "../etc" at speed "10" with the secret', async () => {
      router = makeRouterHarness();
      response = await worker.fetch(
        liveRequest('gw=36&replay=..%2Fetc&speed=10', {
          ...UPGRADE,
          [LIVE_INTERNAL_SECRET_HEADER]: TEST_SECRET,
        }),
        router.env,
        makeCtx()
      );
    });
    Then('the response status is 400', () => {
      expect(response.status).toBe(400);
    });
    And('no live DO is addressed', expectNoDoAddressed);
  });

  Scenario('Live socket opens are rate limited per IP', ({ Given, When, Then, And }) => {
    Given('the client IP has used its live socket allowance for this minute', () => {
      const limiters = makeFakeRateLimitBindings();
      limiters.RL_LIVE_WS.seed(rateLimitKey(RATE_LIMITS.liveWs, CLIENT_IP), 60);
      router = makeRouterHarness(limiters);
    });
    When('a client opens a live socket with gw "12"', async () => {
      response = await worker.fetch(liveRequest('gw=12', UPGRADE), router.env, makeCtx());
    });
    Then('the response status is 429', () => {
      expect(response.status).toBe(429);
    });
    And('no live DO is addressed', expectNoDoAddressed);
  });

  Scenario(
    'A gameweek that has not started is refused while another is current',
    ({ Given, When, Then, And }) => {
      Given('the cached bootstrap says gameweek 12 is current', () => {
        router = makeRouterHarness(makeFakeRateLimitBindings(), bootstrapWithCurrentGameweek(12));
      });
      When('a client opens a live socket with each gw of "13", "14" and "38"', async () => {
        for (const gw of ['13', '14', '38']) {
          responses.push(
            await worker.fetch(liveRequest(`gw=${gw}`, UPGRADE), router.env, makeCtx())
          );
        }
      });
      Then('every response status is 400', () => {
        expect(responses.map((r) => r.status)).toEqual([400, 400, 400]);
      });
      And('no live DO is addressed', expectNoDoAddressed);
    }
  );

  Scenario('The current gameweek and the one before it are served', ({ Given, When, Then }) => {
    Given('the cached bootstrap says gameweek 12 is current', () => {
      router = makeRouterHarness(makeFakeRateLimitBindings(), bootstrapWithCurrentGameweek(12));
    });
    When('a client opens a live socket with each gw of "12" and "11"', async () => {
      for (const gw of ['12', '11']) {
        responses.push(await worker.fetch(liveRequest(`gw=${gw}`, UPGRADE), router.env, makeCtx()));
      }
    });
    Then('the requests are forwarded to the DOs named "gw:12" and "gw:11"', () => {
      expect(responses.map((r) => r.status)).toEqual([200, 200]);
      expect(router.calls.map((c) => c.name)).toEqual(['gw:12', 'gw:11']);
    });
  });

  Scenario('A gameweek well before the current one is refused', ({ Given, When, Then, And }) => {
    Given('the cached bootstrap says gameweek 12 is current', () => {
      router = makeRouterHarness(makeFakeRateLimitBindings(), bootstrapWithCurrentGameweek(12));
    });
    When('a client opens a live socket with gw "5"', async () => {
      response = await worker.fetch(liveRequest('gw=5', UPGRADE), router.env, makeCtx());
    });
    Then('the response status is 400', () => {
      expect(response.status).toBe(400);
    });
    And('no live DO is addressed', expectNoDoAddressed);
  });
});
