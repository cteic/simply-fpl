import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect, vi, type Mock } from 'vitest';

import {
  FIXED_PICKS_MAX_TTL_SECONDS,
  fixedPicksKey,
  fixedPicksRetiredKey,
  LEAGUES_PER_TICK,
  PICKS_CONCURRENCY,
  PROXY_PICKS_TTL_SECONDS,
  runRivalsWarm,
  type RivalsWarmEnv,
} from './rivals-warm';

const feature = await loadFeature('./rivals-warm.feature');

const FPL_BASE_URL = 'https://fpl.test/api';
const SUPABASE_URL = 'https://supabase.test';
const GW = 7;

interface FakeKv {
  kv: RivalsWarmEnv['FPL_CACHE'];
  store: Map<string, string>;
  ttls: Map<string, number | undefined>;
  ops: { count: number };
}

function makeKv(initial: Record<string, string> = {}): FakeKv {
  const store = new Map(Object.entries(initial));
  const ttls = new Map<string, number | undefined>();
  const ops = { count: 0 };
  const kv: RivalsWarmEnv['FPL_CACHE'] = {
    get: async (key) => {
      ops.count += 1;
      return store.get(key) ?? null;
    },
    put: async (key, value, options) => {
      ops.count += 1;
      store.set(key, value);
      ttls.set(key, options?.expirationTtl);
    },
  };
  return { kv, store, ttls, ops };
}

const HOURLY_CRON_SECONDS = 3600;
const PAST_DEADLINE = '2026-12-12T11:00:00Z';

interface GwTimes {
  deadlineTime: string;
  nextDeadlineTime: string | null;
  isFinished: boolean;
}

function bootstrapJson({ deadlineTime, nextDeadlineTime, isFinished }: GwTimes): string {
  const current = {
    id: GW,
    is_current: true,
    finished: isFinished,
    deadline_time: deadlineTime,
  };
  const next =
    nextDeadlineTime === null
      ? []
      : [{ id: GW + 1, is_next: true, finished: false, deadline_time: nextDeadlineTime }];
  return JSON.stringify({ events: [current, ...next] });
}

interface FakeUpstream {
  leagueIds: number[];
  entriesPerLeague: number;
  standingsCalls: number[];
  userLeagueUrls: URL[];
  picksWarmed: Set<number>;
  maxPicksInFlight: number;
  bootstrapFailures: number;
  gw: GwTimes;
}

function makeUpstream(leagueIds: number[], entriesPerLeague: number): FakeUpstream {
  return {
    leagueIds,
    entriesPerLeague,
    standingsCalls: [],
    userLeagueUrls: [],
    picksWarmed: new Set(),
    maxPicksInFlight: 0,
    bootstrapFailures: 0,
    gw: { deadlineTime: PAST_DEADLINE, nextDeadlineTime: null, isFinished: false },
  };
}

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** Serves user_leagues the way PostgREST does: honours `league_id=gt.N` and `limit`. */
function serveUserLeagues(upstream: FakeUpstream, url: URL): Response {
  upstream.userLeagueUrls.push(url);
  const gt = url.searchParams.get('league_id');
  const after = gt?.startsWith('gt.') ? Number(gt.slice(3)) : Number.NEGATIVE_INFINITY;
  const limitParam = url.searchParams.get('limit');
  const limit = limitParam === null ? Number.POSITIVE_INFINITY : Number(limitParam);
  const rows = [...upstream.leagueIds]
    .sort((a, b) => a - b)
    .filter((id) => id > after)
    .slice(0, limit)
    .map((id) => ({ league_id: id }));
  return json(rows);
}

function installFetch(upstream: FakeUpstream): Mock<typeof fetch> {
  let picksInFlight = 0;
  const mock = vi.fn<typeof fetch>(async (input) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());
    if (url.pathname === '/rest/v1/user_leagues') return serveUserLeagues(upstream, url);
    if (url.pathname.endsWith('/bootstrap-static/')) {
      if (upstream.bootstrapFailures > 0) {
        upstream.bootstrapFailures -= 1;
        return new Response('Unavailable', { status: 503 });
      }
      return new Response(bootstrapJson(upstream.gw));
    }
    const standings = /\/leagues-classic\/(\d+)\/standings\/$/.exec(url.pathname);
    if (standings) {
      const leagueId = Number(standings[1]);
      upstream.standingsCalls.push(leagueId);
      const results = Array.from({ length: upstream.entriesPerLeague }, (_, i) => ({
        entry: leagueId * 1000 + i,
      }));
      return json({ standings: { results } });
    }
    const picks = /\/entry\/(\d+)\/event\/\d+\/picks\/$/.exec(url.pathname);
    if (picks) {
      picksInFlight += 1;
      upstream.maxPicksInFlight = Math.max(upstream.maxPicksInFlight, picksInFlight);
      await new Promise((resolve) => setTimeout(resolve, 1));
      picksInFlight -= 1;
      upstream.picksWarmed.add(Number(picks[1]));
      return json({ picks: [] });
    }
    return new Response('Not found', { status: 404 });
  });
  globalThis.fetch = mock;
  return mock;
}

function makeEnv(kv: FakeKv): RivalsWarmEnv {
  return {
    FPL_CACHE: kv.kv,
    FPL_BASE_URL,
    SUPABASE_URL,
    SUPABASE_SERVICE_ROLE: 'service-role',
  };
}

function proxyPicksKey(entry: number): string {
  return `fpl:/entry/${entry}/event/${GW}/picks/`;
}

function leagueEntries(leagueId: number, entries: number): number[] {
  return Array.from({ length: entries }, (_, i) => leagueId * 1000 + i);
}

/** Counts entries warmed under either key: fixed while the gameweek is live, proxy otherwise. */
function cachedPicksCount(kv: FakeKv, leagueId: number, entries: number): number {
  return leagueEntries(leagueId, entries).filter(
    (entry) => kv.store.has(proxyPicksKey(entry)) || kv.store.has(fixedPicksKey(entry, GW))
  ).length;
}

function ttlsFor(kv: FakeKv, keys: string[]): (number | undefined)[] {
  return keys.map((key) => kv.ttls.get(key));
}

function leagueRange(count: number): number[] {
  return Array.from({ length: count }, (_, i) => i + 1);
}

const ORIGINAL_FETCH = globalThis.fetch;

describeFeature(feature, ({ Scenario, AfterEachScenario }) => {
  AfterEachScenario(() => {
    globalThis.fetch = ORIGINAL_FETCH;
  });

  Scenario('One tick warms at most 30 leagues', ({ Given, When, Then, And }) => {
    let upstream: FakeUpstream;
    let kv: FakeKv;

    Given('75 distinct leagues are tracked', () => {
      upstream = makeUpstream(leagueRange(75), 0);
      kv = makeKv();
      installFetch(upstream);
    });

    When('the rivals warm cron runs once', async () => {
      await runRivalsWarm(makeEnv(kv));
    });

    Then('at most 30 leagues are warmed', () => {
      expect(LEAGUES_PER_TICK).toBe(30);
      expect(upstream.standingsCalls.length).toBeGreaterThan(0);
      expect(upstream.standingsCalls.length).toBeLessThanOrEqual(LEAGUES_PER_TICK);
    });

    And('the user_leagues request asks for a page of 30 rows', () => {
      const [first] = upstream.userLeagueUrls;
      expect(first?.searchParams.get('limit')).toBe('30');
      expect(first?.searchParams.get('order')).toBe('league_id.asc');
    });
  });

  Scenario(
    'The cursor advances across ticks and visits every league',
    ({ Given, When, Then, And }) => {
      let upstream: FakeUpstream;
      let kv: FakeKv;

      Given('75 distinct leagues are tracked', () => {
        upstream = makeUpstream(leagueRange(75), 0);
        kv = makeKv();
        installFetch(upstream);
      });

      When('the rivals warm cron runs 3 times', async () => {
        const ticks = Math.ceil(75 / LEAGUES_PER_TICK);
        expect(ticks).toBe(3);
        for (let tick = 0; tick < ticks; tick += 1) {
          await runRivalsWarm(makeEnv(kv));
        }
      });

      Then('every tracked league is warmed exactly once', () => {
        expect(upstream.standingsCalls).toHaveLength(75);
        expect(new Set(upstream.standingsCalls).size).toBe(75);
      });

      And('a fourth run starts again from the first 30 leagues', async () => {
        upstream.standingsCalls = [];
        await runRivalsWarm(makeEnv(kv));
        expect(upstream.standingsCalls.sort((a, b) => a - b)).toEqual(
          leagueRange(LEAGUES_PER_TICK)
        );
      });
    }
  );

  Scenario(
    'Picks fetches for one league are capped at 5 in flight',
    ({ Given, When, Then, And }) => {
      let upstream: FakeUpstream;
      let kv: FakeKv;

      Given('1 tracked league with 50 entries', () => {
        upstream = makeUpstream([314], 50);
        kv = makeKv();
        installFetch(upstream);
      });

      When('the rivals warm cron runs once', async () => {
        await runRivalsWarm(makeEnv(kv));
      });

      Then('all 50 entries have their picks in the cache', () => {
        expect(cachedPicksCount(kv, 314, 50)).toBe(50);
      });

      And('no more than 5 picks fetches are in flight at once', () => {
        expect(upstream.maxPicksInFlight).toBeLessThanOrEqual(PICKS_CONCURRENCY);
        expect(upstream.maxPicksInFlight).toBe(5);
      });
    }
  );

  Scenario(
    'A league warmed earlier this gameweek is warmed again',
    ({ Given, When, Then, And }) => {
      let upstream: FakeUpstream;
      let kv: FakeKv;

      Given('1 tracked league that was already warmed this gameweek', () => {
        upstream = makeUpstream([314], 50);
        kv = makeKv({ [`picks:warm:${GW}:314`]: '2026-12-12T10:00:00.000Z' });
        installFetch(upstream);
      });

      When('the rivals warm cron runs once', async () => {
        await runRivalsWarm(makeEnv(kv));
      });

      Then('the league standings are fetched', () => {
        expect(upstream.standingsCalls).toEqual([314]);
      });

      And('all 50 entries have their picks in the cache', () => {
        expect(cachedPicksCount(kv, 314, 50)).toBe(50);
      });
    }
  );

  Scenario(
    'A tick without a current gameweek keeps its page for the next tick',
    ({ Given, And, When, Then }) => {
      let upstream: FakeUpstream;
      let kv: FakeKv;

      Given('75 distinct leagues are tracked', () => {
        upstream = makeUpstream(leagueRange(75), 0);
        kv = makeKv();
        installFetch(upstream);
      });

      And('the FPL bootstrap request fails once', () => {
        upstream.bootstrapFailures = 1;
      });

      When('the rivals warm cron runs twice', async () => {
        await runRivalsWarm(makeEnv(kv));
        await runRivalsWarm(makeEnv(kv));
      });

      Then('the second run warms the first 30 leagues', () => {
        expect(upstream.standingsCalls.sort((a, b) => a - b)).toEqual(
          leagueRange(LEAGUES_PER_TICK)
        );
      });
    }
  );

  Scenario(
    'A worst-case tick stays under half the Workers subrequest limit',
    ({ Given, When, Then }) => {
      let upstream: FakeUpstream;
      let kv: FakeKv;
      let fetchMock: Mock<typeof fetch>;

      Given('75 tracked leagues with 50 entries each and nothing warmed', () => {
        upstream = makeUpstream(leagueRange(75), 50);
        kv = makeKv();
        fetchMock = installFetch(upstream);
      });

      When('the rivals warm cron runs once', async () => {
        await runRivalsWarm(makeEnv(kv));
      });

      Then('the tick makes at most 5000 fetch and KV calls', () => {
        expect(upstream.standingsCalls).toHaveLength(LEAGUES_PER_TICK);
        expect(upstream.picksWarmed.size).toBe(LEAGUES_PER_TICK * 50);
        const subrequests = fetchMock.mock.calls.length + kv.ops.count;
        expect(subrequests).toBeLessThanOrEqual(5000);
      });
    }
  );

  Scenario(
    'Picks warmed during a live gameweek go to a fixed key that lives until the next deadline',
    ({ Given, And, When, Then }) => {
      let upstream: FakeUpstream;
      let kv: FakeKv;
      const NEXT_DEADLINE_IN_SECONDS = 3 * 24 * 3600;

      Given('1 tracked league with 50 entries', () => {
        upstream = makeUpstream([314], 50);
        kv = makeKv();
        installFetch(upstream);
      });

      And('the current gameweek deadline has passed and it has not finished', () => {
        upstream.gw = {
          deadlineTime: PAST_DEADLINE,
          nextDeadlineTime: new Date(Date.now() + NEXT_DEADLINE_IN_SECONDS * 1000).toISOString(),
          isFinished: false,
        };
      });

      When('the rivals warm cron runs once', async () => {
        await runRivalsWarm(makeEnv(kv));
      });

      Then('every entry has fixed picks that live until the next deadline', () => {
        const ttls = ttlsFor(
          kv,
          leagueEntries(314, 50).map((entry) => fixedPicksKey(entry, GW))
        );
        for (const ttl of ttls) {
          expect(ttl).toBeGreaterThan(HOURLY_CRON_SECONDS);
          expect(ttl).toBeGreaterThan(NEXT_DEADLINE_IN_SECONDS - 60);
          expect(ttl).toBeLessThanOrEqual(NEXT_DEADLINE_IN_SECONDS);
        }
      });

      And('no full picks response is cached past the proxy TTL', () => {
        for (const entry of leagueEntries(314, 50)) {
          const ttl = kv.ttls.get(proxyPicksKey(entry));
          if (ttl !== undefined) expect(ttl).toBeLessThanOrEqual(PROXY_PICKS_TTL_SECONDS);
        }
      });
    }
  );

  Scenario(
    'The fixed key is capped at seven days when there is no next gameweek',
    ({ Given, And, When, Then }) => {
      let upstream: FakeUpstream;
      let kv: FakeKv;

      Given('1 tracked league with 50 entries', () => {
        upstream = makeUpstream([314], 50);
        kv = makeKv();
        installFetch(upstream);
      });

      And('the current gameweek is live and is the last of the season', () => {
        upstream.gw = { deadlineTime: PAST_DEADLINE, nextDeadlineTime: null, isFinished: false };
      });

      When('the rivals warm cron runs once', async () => {
        await runRivalsWarm(makeEnv(kv));
      });

      Then('every fixed picks entry lives seven days', () => {
        const keys = leagueEntries(314, 50).map((entry) => fixedPicksKey(entry, GW));
        for (const ttl of ttlsFor(kv, keys)) expect(ttl).toBe(FIXED_PICKS_MAX_TTL_SECONDS);
      });
    }
  );

  Scenario(
    'Picks warmed before the deadline keep the short proxy TTL',
    ({ Given, And, When, Then }) => {
      let upstream: FakeUpstream;
      let kv: FakeKv;

      Given('1 tracked league with 50 entries', () => {
        upstream = makeUpstream([314], 50);
        kv = makeKv();
        installFetch(upstream);
      });

      And('the current gameweek deadline is still ahead', () => {
        upstream.gw = {
          deadlineTime: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
          nextDeadlineTime: null,
          isFinished: false,
        };
      });

      When('the rivals warm cron runs once', async () => {
        await runRivalsWarm(makeEnv(kv));
      });

      Then('every warmed picks entry expires after 60 seconds', () => {
        expect(PROXY_PICKS_TTL_SECONDS).toBe(60);
        for (const ttl of ttlsFor(kv, leagueEntries(314, 50).map(proxyPicksKey))) {
          expect(ttl).toBe(PROXY_PICKS_TTL_SECONDS);
        }
      });

      And('no fixed picks are stored', () => {
        for (const entry of leagueEntries(314, 50)) {
          expect(kv.store.has(fixedPicksKey(entry, GW))).toBe(false);
        }
      });
    }
  );

  Scenario(
    'Picks warmed after the gameweek finishes are not stored as fixed',
    ({ Given, And, When, Then }) => {
      let upstream: FakeUpstream;
      let kv: FakeKv;

      Given('1 tracked league with 50 entries', () => {
        upstream = makeUpstream([314], 50);
        kv = makeKv();
        installFetch(upstream);
      });

      And('the current gameweek has finished', () => {
        upstream.gw = { deadlineTime: PAST_DEADLINE, nextDeadlineTime: null, isFinished: true };
      });

      When('the rivals warm cron runs once', async () => {
        await runRivalsWarm(makeEnv(kv));
      });

      Then('every warmed picks entry expires after 60 seconds', () => {
        for (const ttl of ttlsFor(kv, leagueEntries(314, 50).map(proxyPicksKey))) {
          expect(ttl).toBe(PROXY_PICKS_TTL_SECONDS);
        }
      });

      And('no fixed picks are stored', () => {
        for (const entry of leagueEntries(314, 50)) {
          expect(kv.store.has(fixedPicksKey(entry, GW))).toBe(false);
        }
      });

      And('the gameweek is marked retired for fixed picks', () => {
        expect(kv.store.get(fixedPicksRetiredKey(GW))).toBe('1');
      });
    }
  );
});
