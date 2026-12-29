import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LiveGwDO } from './live-gw-do';
import {
  createFakeKv,
  createFakeSocket,
  createFakeStorage,
  makeSnapshot,
  type FakeKv,
  type FakeSocket,
  type FakeStorage,
} from './test-support/live-gw-fakes';

const ORIGINAL_FETCH = globalThis.fetch;

function makeEvent(id: number, state: { isCurrent: boolean; finished: boolean }) {
  return {
    id,
    name: `GW${id}`,
    deadline_time: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
    is_current: state.isCurrent,
    is_next: false,
    is_previous: false,
    average_entry_score: 0,
    highest_score: null,
    finished: state.finished,
  };
}

function makeFinishedFixture(event: number) {
  return {
    id: event,
    event,
    finished: true,
    kickoff_time: new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString(),
    team_h: 1,
    team_a: 2,
    team_h_score: 1,
    team_a_score: 0,
    team_h_difficulty: 3,
    team_a_difficulty: 3,
  };
}

describe('LiveGwDO.alarm for a gameweek that is not the current event', () => {
  beforeEach(() => {
    globalThis.fetch = vi.fn();
  });

  afterEach(() => {
    globalThis.fetch = ORIGINAL_FETCH;
    vi.restoreAllMocks();
  });

  function makeInstance(storage: FakeStorage, kv: FakeKv, sockets: FakeSocket[] = []): LiveGwDO {
    const fakeState = {
      storage,
      getWebSockets: () => sockets,
      acceptWebSocket: () => {},
    } as unknown as DurableObjectState;
    return new LiveGwDO(fakeState, {
      FPL_BASE_URL: 'https://fpl.example/api',
      FPL_CACHE: kv as unknown as KVNamespace,
    });
  }

  function finishedGameweekKv(currentGw: number): FakeKv {
    return createFakeKv({
      'fpl:/bootstrap-static/': JSON.stringify({
        events: [
          makeEvent(currentGw, { isCurrent: true, finished: true }),
          makeEvent(currentGw + 1, { isCurrent: false, finished: false }),
        ],
      }),
      'fpl:/fixtures/': JSON.stringify([makeFinishedFixture(currentGw)]),
    });
  }

  it('does not mark a future gameweek finished because the current one has ended', async () => {
    const storage = createFakeStorage();
    await storage.put('gw', 13);
    vi.mocked(globalThis.fetch).mockImplementation(
      async () => new Response(JSON.stringify(makeSnapshot(0)), { status: 200 })
    );

    const doInstance = makeInstance(storage, finishedGameweekKv(12));
    await doInstance.alarm();

    expect(await storage.get<boolean>('finished')).toBeUndefined();
    expect(storage.alarm).toBeNull();

    await doInstance.alarm();
    expect(vi.mocked(globalThis.fetch)).toHaveBeenCalledTimes(2);
  });

  it('polls at the idle cadence while a client stays connected', async () => {
    const storage = createFakeStorage();
    await storage.put('gw', 13);
    vi.mocked(globalThis.fetch).mockResolvedValueOnce(
      new Response(JSON.stringify(makeSnapshot(0)), { status: 200 })
    );

    const before = Date.now();
    const doInstance = makeInstance(storage, finishedGameweekKv(12), [createFakeSocket()]);
    await doInstance.alarm();

    expect(await storage.get<boolean>('finished')).toBeUndefined();
    expect(storage.alarm).toBeGreaterThanOrEqual(before + 300_000);
  });

  it('clears a finished flag once its gameweek is the current event and still running', async () => {
    const storage = createFakeStorage();
    await storage.put('gw', 13);
    await storage.put('finished', true);
    vi.mocked(globalThis.fetch).mockResolvedValueOnce(
      new Response(JSON.stringify(makeSnapshot(4)), { status: 200 })
    );
    const kv = createFakeKv({
      'fpl:/bootstrap-static/': JSON.stringify({
        events: [
          makeEvent(12, { isCurrent: false, finished: true }),
          makeEvent(13, { isCurrent: true, finished: false }),
        ],
      }),
      'fpl:/fixtures/': JSON.stringify([]),
    });

    const socket = createFakeSocket();
    const doInstance = makeInstance(storage, kv, [socket]);
    await doInstance.alarm();

    expect(vi.mocked(globalThis.fetch)).toHaveBeenCalledTimes(1);
    expect(await storage.get<boolean>('finished')).toBeUndefined();
    expect(socket.sent).toHaveLength(1);
    expect(kv.putCalls.map((call) => call.key)).toEqual(['live:gw:13']);
  });
});

describe('LiveGwDO.fetch per-address socket cap', () => {
  const CLIENT_IP = '203.0.113.7';

  function makeInstance(heldByClient: number, accepted: string[][]): LiveGwDO {
    const fakeState = {
      storage: createFakeStorage(),
      getWebSockets: (tag?: string) =>
        tag === `ip:${CLIENT_IP}`
          ? Array.from({ length: heldByClient }, () => createFakeSocket())
          : [],
      acceptWebSocket: (_socket: unknown, tags: string[] = []) => {
        accepted.push(tags);
      },
    } as unknown as DurableObjectState;
    return new LiveGwDO(fakeState, {
      FPL_BASE_URL: 'https://fpl.example/api',
      FPL_CACHE: createFakeKv() as unknown as KVNamespace,
    });
  }

  function upgradeFrom(ip: string): Request {
    return new Request('https://do.example/live/ws?gw=12', {
      headers: { Upgrade: 'websocket', Origin: 'https://simplyfpl.com', 'CF-Connecting-IP': ip },
    });
  }

  async function fetchUpgrade(doInstance: LiveGwDO, request: Request): Promise<Response | null> {
    // Node has no WebSocketPair and refuses a 101 Response. Polyfill the pair
    // and treat the RangeError as an accepted upgrade.
    Object.defineProperty(globalThis, 'WebSocketPair', {
      configurable: true,
      value: function WebSocketPair() {
        const fake = { send: () => {}, close: () => {} };
        return { 0: fake, 1: fake };
      },
    });
    try {
      return await doInstance.fetch(request);
    } catch (err) {
      if (err instanceof RangeError) return null;
      throw err;
    }
  }

  it('refuses a new socket from an address that already holds the per-address limit', async () => {
    const accepted: string[][] = [];
    const res = await fetchUpgrade(makeInstance(50, accepted), upgradeFrom(CLIENT_IP));
    expect(res?.status).toBe(429);
    expect(accepted).toHaveLength(0);
  });

  it('accepts a socket under the limit and tags it with the client address', async () => {
    const accepted: string[][] = [];
    await fetchUpgrade(makeInstance(49, accepted), upgradeFrom(CLIENT_IP));
    expect(accepted).toEqual([[`ip:${CLIENT_IP}`]]);
  });

  it('still accepts another address while one address is at its limit', async () => {
    const accepted: string[][] = [];
    await fetchUpgrade(makeInstance(50, accepted), upgradeFrom('198.51.100.9'));
    expect(accepted).toEqual([['ip:198.51.100.9']]);
  });
});
