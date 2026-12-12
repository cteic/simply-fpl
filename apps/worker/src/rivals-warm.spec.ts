import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect, vi, type Mock } from 'vitest';

import {
  LEAGUES_PER_TICK,
  PICKS_CONCURRENCY,
  RIVALS_WARM_CURSOR_KEY,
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
}

function makeKv(initial: Record<string, string> = {}): FakeKv {
  const store = new Map(Object.entries(initial));
  const kv: RivalsWarmEnv['FPL_CACHE'] = {
    get: async (key) => store.get(key) ?? null,
    put: async (key, value) => {
      store.set(key, value);
    },
  };
  return { kv, store };
}

function bootstrapJson(): string {
  return JSON.stringify({ events: [{ id: GW, is_current: true }] });
}

interface FakeUpstream {
  leagueIds: number[];
  entriesPerLeague: number;
  standingsCalls: number[];
  userLeagueUrls: URL[];
  picksWarmed: Set<number>;
  maxPicksInFlight: number;
}

function makeUpstream(leagueIds: number[], entriesPerLeague: number): FakeUpstream {
  return {
    leagueIds,
    entriesPerLeague,
    standingsCalls: [],
    userLeagueUrls: [],
    picksWarmed: new Set(),
    maxPicksInFlight: 0,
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
    if (url.pathname.endsWith('/bootstrap-static/')) return new Response(bootstrapJson());
    const standings = /\/leagues-classic\/(\d+)\/standings\/$/.exec(url.pathname);
    if (standings) {
      upstream.standingsCalls.push(Number(standings[1]));
      const results = Array.from({ length: upstream.entriesPerLeague }, (_, i) => ({
        entry: 1000 + i,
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

function leagueRange(count: number): number[] {
  return Array.from({ length: count }, (_, i) => i + 1);
}

const ORIGINAL_FETCH = globalThis.fetch;

describeFeature(feature, ({ Scenario, AfterEachScenario }) => {
  AfterEachScenario(() => {
    globalThis.fetch = ORIGINAL_FETCH;
  });

  Scenario('One tick warms at most 500 leagues', ({ Given, When, Then, And }) => {
    let upstream: FakeUpstream;
    let kv: FakeKv;

    Given('1200 distinct leagues are tracked', () => {
      upstream = makeUpstream(leagueRange(1200), 0);
      kv = makeKv();
      installFetch(upstream);
    });

    When('the rivals warm cron runs once', async () => {
      await runRivalsWarm(makeEnv(kv));
    });

    Then('at most 500 leagues are warmed', () => {
      expect(upstream.standingsCalls.length).toBeGreaterThan(0);
      expect(upstream.standingsCalls.length).toBeLessThanOrEqual(LEAGUES_PER_TICK);
    });

    And('the user_leagues request asks for a page of 500 rows', () => {
      const [first] = upstream.userLeagueUrls;
      expect(first?.searchParams.get('limit')).toBe('500');
      expect(first?.searchParams.get('order')).toBe('league_id.asc');
    });
  });

  Scenario(
    'The cursor advances across ticks and visits every league',
    ({ Given, When, Then, And }) => {
      let upstream: FakeUpstream;
      let kv: FakeKv;

      Given('1200 distinct leagues are tracked', () => {
        upstream = makeUpstream(leagueRange(1200), 0);
        kv = makeKv();
        installFetch(upstream);
      });

      When('the rivals warm cron runs 3 times', async () => {
        const ticks = Math.ceil(1200 / LEAGUES_PER_TICK);
        expect(ticks).toBe(3);
        for (let tick = 0; tick < ticks; tick += 1) {
          await runRivalsWarm(makeEnv(kv));
        }
      });

      Then('every tracked league is warmed exactly once', () => {
        expect(upstream.standingsCalls).toHaveLength(1200);
        expect(new Set(upstream.standingsCalls).size).toBe(1200);
      });

      And('the cursor wraps back to the start', () => {
        expect(kv.store.get(RIVALS_WARM_CURSOR_KEY)).toBe('0');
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

      Then('all 50 entries have their picks warmed', () => {
        expect(upstream.picksWarmed.size).toBe(50);
      });

      And('no more than 5 picks fetches are in flight at once', () => {
        expect(upstream.maxPicksInFlight).toBeLessThanOrEqual(PICKS_CONCURRENCY);
        expect(upstream.maxPicksInFlight).toBe(5);
      });
    }
  );

  Scenario('A league already warmed this gameweek is skipped', ({ Given, When, Then }) => {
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

    Then('the league standings are not fetched', () => {
      expect(upstream.standingsCalls).toHaveLength(0);
    });
  });
});
