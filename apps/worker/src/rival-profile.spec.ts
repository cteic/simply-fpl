import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type {
  FplBootstrapStatic,
  FplEntryHistory,
  FplEntryHistoryRow,
  FplEvent,
  FplPlayer,
  RivalProfileResponse,
} from '@simplyfpl/types';

import { handleRivalProfile, type RivalProfileResult } from './rival-profile';
import type { RivalProfileEnv, RivalProfileStore } from './rival-profile-cache';
import { settledPicksKey } from './rival-profile-picks';

const feature = await loadFeature('./rival-profile.feature');

const BASE = 'https://fpl.test/api';
const RIVAL = 77;
const VIEWER = 88;
const HAALAND = 1;
const SALAH = 2;
const ISAK = 3;
const HAALAND_CLUB = 10;
const SALAH_CLUB = 20;
const ISAK_CLUB = 30;
const ORIGINAL_FETCH = globalThis.fetch;

interface FakeStore {
  store: RivalProfileStore;
  values: Map<string, string>;
  ttls: Map<string, number | undefined>;
  metadata: Map<string, unknown>;
  /** While on, reads of settled picks return nothing, as a stale replica would. */
  stale: { isOn: boolean };
}

function makeStore(): FakeStore {
  const values = new Map<string, string>();
  const ttls = new Map<string, number | undefined>();
  const metadata = new Map<string, unknown>();
  const stale = { isOn: false };
  const store: RivalProfileStore = {
    get: (key) =>
      Promise.resolve(
        stale.isOn && key.startsWith('rival:picks:') ? null : (values.get(key) ?? null)
      ),
    put: (key, value, options) => {
      values.set(key, value);
      ttls.set(key, options?.expirationTtl);
      metadata.set(key, options?.metadata);
      return Promise.resolve();
    },
  };
  return { store, values, ttls, metadata, stale };
}

interface PlayerSeed {
  id: number;
  team: number;
  ownership: string;
}

function makePlayer({ id, team, ownership }: PlayerSeed): FplPlayer {
  return {
    id,
    web_name: `Player ${id}`,
    first_name: '',
    second_name: '',
    team,
    element_type: 4,
    now_cost: 100,
    total_points: 0,
    event_points: 0,
    selected_by_percent: ownership,
    transfers_in_event: 0,
    transfers_out_event: 0,
    chance_of_playing_next_round: null,
    news: '',
    status: 'a',
    ep_next: '5.0',
  };
}

function makeEvent(id: number, overrides: Partial<FplEvent>): FplEvent {
  return {
    id,
    name: `Gameweek ${id}`,
    deadline_time: `2026-08-${String(10 + id * 2).padStart(2, '0')}T17:30:00Z`,
    is_current: false,
    is_next: false,
    is_previous: false,
    average_entry_score: 50,
    highest_score: 100,
    finished: false,
    ...overrides,
  };
}

function makeBootstrap(): FplBootstrapStatic {
  return {
    elements: [
      makePlayer({ id: HAALAND, team: HAALAND_CLUB, ownership: '60.0' }),
      makePlayer({ id: SALAH, team: SALAH_CLUB, ownership: '40.0' }),
      makePlayer({ id: ISAK, team: ISAK_CLUB, ownership: '10.0' }),
    ],
    teams: [],
    element_types: [],
    events: [
      makeEvent(1, { finished: true, data_checked: true }),
      makeEvent(2, { finished: true, data_checked: true }),
      makeEvent(3, { finished: true, data_checked: true }),
      makeEvent(4, { is_current: true }),
      makeEvent(5, { is_next: true }),
    ],
  };
}

function makeRow(event: number, totalPoints: number): FplEntryHistoryRow {
  return {
    event,
    points: 50,
    total_points: totalPoints,
    rank: 1,
    rank_sort: 1,
    overall_rank: 1,
    event_transfers: 0,
    event_transfers_cost: 0,
    points_on_bench: 0,
  };
}

function makeHistory(totals: number[]): FplEntryHistory {
  return { current: totals.map((total, index) => makeRow(index + 1, total)), past: [], chips: [] };
}

function makePicksBody(): unknown {
  return {
    active_chip: null,
    automatic_subs: [],
    picks: [HAALAND, SALAH, ISAK].map((element, index) => ({
      element,
      position: index + 1,
      multiplier: element === HAALAND ? 2 : 1,
      is_captain: element === HAALAND,
      is_vice_captain: element === SALAH,
    })),
  };
}

function fixture(teamH: number, teamA: number): unknown {
  return { id: teamH, event: 5, team_h: teamH, team_a: teamA };
}

interface World {
  kv: FakeStore;
  bootstrap: FplBootstrapStatic;
  fixtures: unknown[];
  histories: Map<number, FplEntryHistory>;
  failOnce: Set<string>;
  failAlways: Set<string>;
  malformed: Set<string>;
  isChanceFieldDropped: boolean;
  fetched: string[];
  result: RivalProfileResult | null;
}

function makeWorld(): World {
  return {
    kv: makeStore(),
    bootstrap: makeBootstrap(),
    fixtures: [fixture(HAALAND_CLUB, SALAH_CLUB), fixture(ISAK_CLUB, 40)],
    histories: new Map(),
    failOnce: new Set(),
    failAlways: new Set(),
    malformed: new Set(),
    isChanceFieldDropped: false,
    fetched: [],
    result: null,
  };
}

function entryIdFrom(path: string): number {
  return Number(/^\/entry\/(\d+)\//.exec(path)?.[1]);
}

function bodyFor(world: World, path: string): unknown {
  if (path === '/bootstrap-static/') {
    if (!world.isChanceFieldDropped) return world.bootstrap;
    const [first, ...rest] = world.bootstrap.elements;
    if (!first) return world.bootstrap;
    const withoutChance = Object.fromEntries(
      Object.entries(first).filter(([field]) => field !== 'chance_of_playing_next_round')
    );
    return { ...world.bootstrap, elements: [withoutChance, ...rest] };
  }
  if (path.startsWith('/fixtures/')) return world.fixtures;
  if (path.endsWith('/history/')) return world.histories.get(entryIdFrom(path)) ?? null;
  if (path.endsWith('/transfers/')) return [];
  if (path.endsWith('/picks/')) return makePicksBody();
  return null;
}

function installFetch(world: World): void {
  globalThis.fetch = (input: RequestInfo | URL) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const path = `${url.pathname.replace('/api', '')}${url.search}`;
    world.fetched.push(path);
    if (world.failAlways.has(path) || world.failOnce.delete(path)) {
      return Promise.resolve(new Response('upstream down', { status: 503 }));
    }
    if (world.malformed.has(path)) {
      const malformedBody =
        path === '/bootstrap-static/'
          ? '{"events":[null],"elements":[]}'
          : '{"current":"not a list"}';
      return Promise.resolve(new Response(malformedBody, { status: 200 }));
    }
    const body = bodyFor(world, path);
    return Promise.resolve(
      body === null
        ? new Response('Not found', { status: 404 })
        : new Response(JSON.stringify(body), { status: 200 })
    );
  };
}

async function request(world: World, entryId: number, userEntryId?: number): Promise<void> {
  const env: RivalProfileEnv = { FPL_CACHE: world.kv.store, FPL_BASE_URL: BASE };
  const waiters: Promise<unknown>[] = [];
  world.fetched = [];
  world.result = await handleRivalProfile(
    env,
    { waitUntil: (promise) => void waiters.push(promise) },
    userEntryId === undefined ? { entryId } : { entryId, userEntryId }
  );
  await Promise.all(waiters);
}

function profileBody(world: World): RivalProfileResponse {
  const body = world.result?.body;
  if (!body || 'error' in body) throw new Error('expected a rival profile');
  return body;
}

function picksPath(event: number): string {
  return `/entry/${RIVAL}/event/${event}/picks/`;
}

function storedSettledEvents(world: World): string[] {
  const prefix = settledPicksKey(world.bootstrap, RIVAL, 0).replace(/0$/, '');
  return [...world.kv.values.keys()]
    .filter((key) => key.startsWith(prefix))
    .map((key) => key.slice(prefix.length))
    .sort();
}

type Step = (name: string, fn: () => void | Promise<void>) => void;

describeFeature(feature, ({ Background, Scenario, AfterEachScenario }) => {
  let world: World;

  AfterEachScenario(() => {
    globalThis.fetch = ORIGINAL_FETCH;
  });

  Background(({ Given, And }) => {
    Given('a season where GW1 to GW3 are settled, GW4 is in progress and GW5 is next', () => {
      world = makeWorld();
      installFetch(world);
    });
    And('rival 77 has captained Haaland in every gameweek played', () => {
      world.histories.set(RIVAL, makeHistory([50, 100, 150, 200]));
    });
  });

  function whenRequested(When: Step, entryId = RIVAL): void {
    When(`I request the rival profile for entry ${entryId}`, async () => {
      await request(world, entryId);
    });
  }

  function givenRequestedOnce(step: Step): void {
    step('the rival profile for entry 77 has been requested once', async () => {
      await request(world, RIVAL);
    });
  }

  function thenCaptain(Then: Step, name: string, element: number): void {
    Then(`the predicted captain for GW5 is ${name}`, () => {
      expect(profileBody(world).gw).toBe(5);
      expect(profileBody(world).captainCall.element).toBe(element);
    });
  }

  function thenSettledStored(step: Step): void {
    step('the picks for GW1 to GW3 are stored with no expiry', () => {
      expect(storedSettledEvents(world)).toEqual(['1', '2', '3']);
      for (const event of [1, 2, 3]) {
        const key = settledPicksKey(world.bootstrap, RIVAL, event);
        expect(world.kv.ttls.has(key)).toBe(true);
        expect(world.kv.ttls.get(key)).toBeUndefined();
      }
    });
  }

  Scenario('The first request builds the profile and the captain call', ({ When, Then, And }) => {
    whenRequested(When);
    Then('the response is a profile for entry 77 covering 4 gameweeks', () => {
      expect(world.result?.status).toBe(200);
      expect(profileBody(world).entryId).toBe(RIVAL);
      expect(profileBody(world).profile.gameweeksPlayed).toBe(4);
      expect(profileBody(world).profile.captainLoyalty).toBe(1);
    });
    thenCaptain(And, 'Haaland', HAALAND);
    And('the response is a cache miss', () => {
      expect(world.result?.cache).toBe('MISS');
    });
  });

  Scenario('Settled gameweek picks are kept with no expiry', ({ When, Then, And }) => {
    whenRequested(When);
    thenSettledStored(Then);
    And('the picks for GW4 are stored for 60 seconds', () => {
      expect(world.kv.ttls.get(`fpl:${picksPath(4)}`)).toBe(60);
    });
  });

  Scenario('Shared FPL keys are stored with their expiry recorded', ({ When, Then, And }) => {
    whenRequested(When);
    Then('bootstrap-static is stored for 1 hour with its expiry recorded', () => {
      expect(world.kv.ttls.get('fpl:/bootstrap-static/')).toBe(3600);
      expect(world.kv.metadata.get('fpl:/bootstrap-static/')).toEqual({
        expiresAt: expect.any(Number),
      });
    });
    And('the picks for GW4 are stored with no expiry record', () => {
      expect(world.kv.metadata.has(`fpl:${picksPath(4)}`)).toBe(true);
      expect(world.kv.metadata.get(`fpl:${picksPath(4)}`)).toBeUndefined();
    });
  });

  Scenario('A second request does not fetch settled picks again', ({ Given, When, Then, And }) => {
    givenRequestedOnce(Given);
    whenRequested(When);
    Then('no settled gameweek picks were fetched from FPL', () => {
      expect(world.fetched).toEqual([]);
    });
    And('the response is a cache hit', () => {
      expect(world.result?.cache).toBe('HIT');
      expect(profileBody(world).captainCall.element).toBe(HAALAND);
    });
  });

  Scenario(
    'A gameweek that failed to load is fetched again next time',
    ({ Given, When, Then, And }) => {
      Given('FPL fails the GW2 picks call once', () => {
        world.failOnce.add(picksPath(2));
      });
      givenRequestedOnce(And);
      whenRequested(When);
      Then('only the GW2 picks were fetched from FPL', () => {
        expect(world.fetched).toEqual([picksPath(2)]);
      });
      thenSettledStored(And);
    }
  );

  Scenario('An injured player is not the predicted captain', ({ Given, When, Then, And }) => {
    Given('Haaland is flagged as injured in the full bootstrap', () => {
      world.bootstrap = {
        ...world.bootstrap,
        elements: world.bootstrap.elements.map((player) =>
          player.id === HAALAND
            ? { ...player, status: 'i', chance_of_playing_next_round: 0 }
            : player
        ),
      };
    });
    whenRequested(When);
    thenCaptain(Then, 'Salah', SALAH);
    And('Haaland is listed as a flagged starter', () => {
      expect(profileBody(world).profile.flaggedStarters).toEqual([HAALAND]);
    });
  });

  Scenario(
    'A player with no fixture next gameweek is not the predicted captain',
    ({ Given, When, Then }) => {
      Given("Haaland's club has no fixture in GW5", () => {
        world.fixtures = [fixture(SALAH_CLUB, ISAK_CLUB)];
      });
      whenRequested(When);
      thenCaptain(Then, 'Salah', SALAH);
    }
  );

  Scenario("The viewer's entry supplies the hits-when-behind figure", ({ Given, When, Then }) => {
    Given('viewer 88 has led rival 77 since GW1', () => {
      world.histories.set(VIEWER, makeHistory([60, 120, 180, 240]));
    });
    When('I request the rival profile for entry 77 as viewer 88', async () => {
      await request(world, RIVAL, VIEWER);
    });
    Then('the hits-when-behind rate is 0', () => {
      expect(profileBody(world).profile.hitsWhenBehind).toBe(0);
    });
  });

  Scenario('Without a viewer the hits-when-behind figure is unknown', ({ When, Then }) => {
    whenRequested(When);
    Then('the hits-when-behind rate is unknown', () => {
      expect(profileBody(world).profile.hitsWhenBehind).toBeNull();
    });
  });

  Scenario('An unknown entry is not found', ({ When, Then }) => {
    whenRequested(When, 404);
    Then('the response status is 404', () => {
      expect(world.result?.status).toBe(404);
    });
  });

  Scenario(
    "An FPL outage on a rival's history is not reported as a missing entry",
    ({ Given, When, Then }) => {
      Given('FPL fails the history call for entry 77', () => {
        world.failAlways.add(`/entry/${RIVAL}/history/`);
      });
      whenRequested(When);
      Then('the response status is 502', () => {
        expect(world.result?.status).toBe(502);
      });
    }
  );

  Scenario('A malformed history body is reported as a bad gateway', ({ Given, When, Then }) => {
    Given('FPL returns a malformed history for entry 77', () => {
      world.malformed.add(`/entry/${RIVAL}/history/`);
    });
    whenRequested(When);
    Then('the response status is 502', () => {
      expect(world.result?.status).toBe(502);
    });
  });

  Scenario(
    'A request that read stale storage does not erase gameweeks stored meanwhile',
    ({ Given, And, When, Then }) => {
      Given('FPL fails the GW3 picks call once', () => {
        world.failOnce.add(picksPath(3));
      });
      givenRequestedOnce(And);
      And('storage returns stale reads of settled picks', () => {
        world.kv.stale.isOn = true;
        world.failAlways.add(picksPath(1));
        world.failAlways.add(picksPath(2));
      });
      whenRequested(When);
      Then('the picks for GW1 to GW3 are stored with no expiry', () => {
        expect(storedSettledEvents(world)).toEqual(['1', '2', '3']);
      });
    }
  );

  Scenario('A malformed bootstrap item is reported as a bad gateway', ({ Given, When, Then }) => {
    Given('FPL returns a bootstrap with a null event', () => {
      world.malformed.add('/bootstrap-static/');
    });
    whenRequested(When);
    Then('the response status is 502', () => {
      expect(world.result?.status).toBe(502);
    });
  });

  Scenario(
    'A player missing its chance of playing is reported as a bad gateway',
    ({ Given, When, Then }) => {
      Given('FPL returns a bootstrap with a player that has no chance of playing', () => {
        world.isChanceFieldDropped = true;
      });
      whenRequested(When);
      Then('the response status is 502', () => {
        expect(world.result?.status).toBe(502);
      });
    }
  );

  Scenario('A bootstrap failure is reported as a bad gateway', ({ Given, When, Then }) => {
    Given('FPL fails the bootstrap call', () => {
      world.failAlways.add('/bootstrap-static/');
    });
    whenRequested(When);
    Then('the response status is 502', () => {
      expect(world.result?.status).toBe(502);
    });
  });
});
