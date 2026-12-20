import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type {
  CaptainCall,
  FplBootstrapStatic,
  FplEntryGameweekPicks,
  FplEntryHistoryRow,
  FplFixture,
  FplPlayer,
  RivalProfile,
  RivalSeasonData,
} from '@simplyfpl/types';

import { buildRivalProfile, predictCaptain } from './rival-profile';

const feature = await loadFeature('./rival-profile.feature');

const HAALAND = 1;
const SALAH = 2;
const ISAK = 3;
const HAALAND_TEAM = 10;
const HOUR_MS = 3_600_000;
const FIRST_DEADLINE = Date.parse('2025-08-15T17:30:00Z');
const WEEK_MS = 7 * 24 * HOUR_MS;

function deadlineFor(event: number): number {
  return FIRST_DEADLINE + (event - 1) * WEEK_MS;
}

interface PlayerSeed {
  id: number;
  name: string;
  ownership: string;
  expected: string;
}

function makePlayer({ id, name, ownership, expected }: PlayerSeed): FplPlayer {
  return {
    id,
    web_name: name,
    first_name: name,
    second_name: name,
    team: id === HAALAND ? HAALAND_TEAM : 20 + id,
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
    ep_next: expected,
  };
}

function makeBootstrap(): FplBootstrapStatic {
  return {
    elements: [
      makePlayer({ id: HAALAND, name: 'Haaland', ownership: '60.0', expected: '6.0' }),
      makePlayer({ id: SALAH, name: 'Salah', ownership: '40.0', expected: '7.5' }),
      makePlayer({ id: ISAK, name: 'Isak', ownership: '10.0', expected: '5.0' }),
    ],
    teams: [],
    element_types: [],
    events: Array.from({ length: 38 }, (_, index) => ({
      id: index + 1,
      name: `Gameweek ${index + 1}`,
      deadline_time: new Date(deadlineFor(index + 1)).toISOString(),
      is_current: false,
      is_next: false,
      is_previous: false,
      average_entry_score: 50,
      highest_score: 100,
      finished: true,
    })),
  };
}

function makeRow(event: number, overrides: Partial<FplEntryHistoryRow> = {}): FplEntryHistoryRow {
  return {
    event,
    points: 50,
    total_points: 50 * event,
    rank: 1,
    rank_sort: 1,
    overall_rank: 1,
    event_transfers: 0,
    event_transfers_cost: 0,
    points_on_bench: 0,
    ...overrides,
  };
}

interface PicksSeed {
  event: number;
  captain: number;
  starters?: number[];
  activeChip?: string | null;
}

function makePicks({
  event,
  captain,
  starters = [HAALAND, SALAH, ISAK],
  activeChip = null,
}: PicksSeed): FplEntryGameweekPicks {
  return {
    active_chip: activeChip,
    automatic_subs: [],
    entry_history: makeRow(event),
    picks: starters.map((element, index) => ({
      element,
      position: index + 1,
      multiplier: element === captain ? 2 : 1,
      is_captain: element === captain,
      is_vice_captain: false,
    })),
  };
}

function makeData(overrides: Partial<RivalSeasonData> = {}): RivalSeasonData {
  return {
    entryId: 99,
    history: { current: [], past: [], chips: [] },
    transfers: [],
    picksByEvent: {},
    ...overrides,
  };
}

function captainSeason(captains: number[]): RivalSeasonData {
  return makeData({
    history: { current: captains.map((_, index) => makeRow(index + 1)), past: [], chips: [] },
    picksByEvent: Object.fromEntries(
      captains.map((captain, index) => [index + 1, makePicks({ event: index + 1, captain })])
    ),
  });
}

function transferSeason(transfers: number[], costs: number[] = []): RivalSeasonData {
  return makeData({
    history: {
      current: transfers.map((count, index) =>
        makeRow(index + 1, { event_transfers: count, event_transfers_cost: costs[index] ?? 0 })
      ),
      past: [],
      chips: [],
    },
  });
}

function makeProfile(captainLoyalty: number, lastCaptain: number): RivalProfile {
  return {
    ...buildRivalProfile(makeData(), makeBootstrap()),
    captainLoyalty,
    lastCaptain,
  };
}

function fixtureFor(teamH: number, teamA: number): FplFixture {
  return {
    id: teamH,
    event: 5,
    finished: false,
    kickoff_time: null,
    team_h: teamH,
    team_a: teamA,
    team_h_score: null,
    team_a_score: null,
    team_h_difficulty: 3,
    team_a_difficulty: 3,
  };
}

describeFeature(feature, ({ Background, Scenario }) => {
  let bootstrap: FplBootstrapStatic;
  let data: RivalSeasonData;
  let userHistory: FplEntryHistoryRow[] | undefined;
  let profile: RivalProfile;
  let fixtures: FplFixture[] | undefined;
  let call: CaptainCall;

  function injure(element: number) {
    bootstrap = {
      ...bootstrap,
      elements: bootstrap.elements.map((player) =>
        player.id === element ? { ...player, status: 'i', chance_of_playing_next_round: 0 } : player
      ),
    };
  }

  Background(({ Given }) => {
    Given('a field where Haaland is owned by 60 percent, Salah by 40 and Isak by 10', () => {
      bootstrap = makeBootstrap();
      userHistory = undefined;
      fixtures = undefined;
    });
  });

  function givenCaptains(
    Given: (name: string, fn: () => void) => void,
    haaland: number,
    isak: number
  ) {
    Given(`a rival who captained Haaland in ${haaland} gameweeks and Isak in ${isak}`, () => {
      data = captainSeason([
        ...Array.from({ length: haaland }, () => HAALAND),
        ...Array.from({ length: isak }, () => ISAK),
      ]);
    });
  }

  function whenBuilt(When: (name: string, fn: () => void) => void) {
    When('I build the rival profile', () => {
      profile = buildRivalProfile(data, bootstrap, userHistory ? { userHistory } : {});
    });
  }

  Scenario(
    'Captain loyalty counts the weeks the captain was the most-owned starter',
    ({ Given, When, Then, And }) => {
      givenCaptains(Given, 3, 1);
      whenBuilt(When);
      Then('the captain loyalty is 0.75', () => {
        expect(profile.captainLoyalty).toBe(0.75);
      });
      And('the favourite captains are Haaland with 3 and Isak with 1', () => {
        expect(profile.favouriteCaptains).toEqual([
          { element: HAALAND, count: 3 },
          { element: ISAK, count: 1 },
        ]);
      });
      And('the last captain is Isak', () => {
        expect(profile.lastCaptain).toBe(ISAK);
      });
    }
  );

  Scenario('Template score is the mean ownership of the starting XI', ({ Given, When, Then }) => {
    givenCaptains(Given, 2, 0);
    whenBuilt(When);
    Then('the template score is 36.67', () => {
      expect(profile.templateScore).toBeCloseTo(36.67, 2);
    });
  });

  Scenario(
    'Hit rate and set-and-forget come from the history rows',
    ({ Given, When, Then, And }) => {
      Given(
        'a rival whose transfers per gameweek were 0, 1, 3 and 0 with hits of 0, 0, 8 and 0',
        () => {
          data = transferSeason([0, 1, 3, 0], [0, 0, 8, 0]);
        }
      );
      whenBuilt(When);
      Then('the hit rate is 0.25', () => {
        expect(profile.hitRate).toBe(0.25);
      });
      And('the set-and-forget share is 0.5', () => {
        expect(profile.setAndForget).toBe(0.5);
      });
      And('the free transfers estimate is 2', () => {
        expect(profile.freeTransfersEstimate).toBe(2);
      });
    }
  );

  Scenario('Banked free transfers are capped at five', ({ Given, When, Then }) => {
    Given('a rival who made no transfers for 8 gameweeks', () => {
      data = transferSeason([0, 0, 0, 0, 0, 0, 0, 0]);
    });
    whenBuilt(When);
    Then('the free transfers estimate is 5', () => {
      expect(profile.freeTransfersEstimate).toBe(5);
    });
  });

  Scenario(
    'A wildcard week leaves the banked free transfers untouched',
    ({ Given, When, Then }) => {
      Given('a rival who banked 2 free transfers then made 9 transfers on a wildcard', () => {
        const season = transferSeason([0, 0, 9, 0]);
        data = {
          ...season,
          history: {
            ...season.history,
            chips: [{ name: 'wildcard', time: '2025-08-28T10:00:00Z', event: 3 }],
          },
        };
      });
      whenBuilt(When);
      Then('the free transfers estimate is 3', () => {
        expect(profile.freeTransfersEstimate).toBe(3);
      });
    }
  );

  Scenario('Hits when behind only counts weeks started below the user', ({ Given, When, Then }) => {
    Given(
      'a rival who trailed the user before gameweeks 3 and 4 and took a hit in gameweek 4',
      () => {
        data = makeData({
          history: {
            current: [
              makeRow(1, { total_points: 60 }),
              makeRow(2, { total_points: 100, event_transfers_cost: 4 }),
              makeRow(3, { total_points: 150 }),
              makeRow(4, { total_points: 200, event_transfers_cost: 4 }),
            ],
            past: [],
            chips: [],
          },
        });
        userHistory = [
          makeRow(1, { total_points: 50 }),
          makeRow(2, { total_points: 120 }),
          makeRow(3, { total_points: 180 }),
          makeRow(4, { total_points: 230 }),
        ];
      }
    );
    When("I build the rival profile against the user's history", () => {
      profile = buildRivalProfile(data, bootstrap, userHistory ? { userHistory } : {});
    });
    Then('the hits-when-behind rate is 0.5', () => {
      expect(profile.hitsWhenBehind).toBe(0.5);
    });
  });

  Scenario("Hits when behind is unknown without the user's history", ({ Given, When, Then }) => {
    givenCaptains(Given, 2, 0);
    whenBuilt(When);
    Then('the hits-when-behind rate is unknown', () => {
      expect(profile.hitsWhenBehind).toBeNull();
    });
  });

  Scenario('Chips left respect the chip windows', ({ Given, When, Then, And }) => {
    Given(
      'a season with one wildcard in gameweeks 2 to 19 and another in gameweeks 20 to 38',
      () => {
        bootstrap = {
          ...bootstrap,
          chips: [
            { name: 'wildcard', number: 1, start_event: 2, stop_event: 19 },
            { name: 'wildcard', number: 1, start_event: 20, stop_event: 38 },
          ],
        };
      }
    );
    And('a rival who played a wildcard in gameweek 9 and has finished gameweek 19', () => {
      data = makeData({
        history: {
          current: Array.from({ length: 19 }, (_, index) => makeRow(index + 1)),
          past: [],
          chips: [{ name: 'wildcard', time: '2025-10-20T10:00:00Z', event: 9 }],
        },
      });
    });
    whenBuilt(When);
    Then('the chips used are a wildcard in gameweek 9', () => {
      expect(profile.chipsUsed.map((chip) => [chip.name, chip.event])).toEqual([['wildcard', 9]]);
    });
    And('the chips left are one wildcard', () => {
      expect(profile.chipsLeft).toEqual(['wildcard']);
    });
  });

  Scenario('Transfer timing is the median hours before the deadline', ({ Given, When, Then }) => {
    Given('a rival who made transfers 2, 10 and 30 hours before the deadline', () => {
      data = makeData({
        transfers: [2, 10, 30].map((hours, index) => ({
          element_in: HAALAND,
          element_in_cost: 140,
          element_out: ISAK,
          element_out_cost: 100,
          entry: 99,
          event: index + 2,
          time: new Date(deadlineFor(index + 2) - hours * HOUR_MS).toISOString(),
        })),
      });
    });
    whenBuilt(When);
    Then('the transfer timing is 10 hours', () => {
      expect(profile.transferTiming).toBe(10);
    });
  });

  Scenario(
    'Transfer timing is unknown for a manager with no transfers',
    ({ Given, When, Then }) => {
      givenCaptains(Given, 2, 0);
      whenBuilt(When);
      Then('the transfer timing is unknown', () => {
        expect(profile.transferTiming).toBeNull();
      });
    }
  );

  Scenario('Flagged starters come from the squad they hold now', ({ Given, When, Then }) => {
    Given('a rival whose latest gameweek was a Free Hit without the injured Salah', () => {
      injure(SALAH);
      data = makeData({
        history: { current: [makeRow(1), makeRow(2)], past: [], chips: [] },
        picksByEvent: {
          1: makePicks({ event: 1, captain: HAALAND, starters: [HAALAND, SALAH] }),
          2: makePicks({
            event: 2,
            captain: HAALAND,
            starters: [HAALAND, ISAK],
            activeChip: 'freehit',
          }),
        },
      });
    });
    whenBuilt(When);
    Then('the flagged starters are Salah', () => {
      expect(profile.flaggedStarters).toEqual([SALAH]);
    });
  });

  function givenRival(Given: (name: string, fn: () => void) => void, loyalty: number) {
    Given(`a rival with captain loyalty ${loyalty} whose last captain was Isak`, () => {
      profile = makeProfile(loyalty, ISAK);
    });
  }

  function whenPredicted(
    When: (name: string, fn: () => void) => void,
    label: string,
    squad: number[]
  ) {
    When(`I predict the captain for a squad of ${label}`, () => {
      call = predictCaptain(profile, squad, fixtures ? { bootstrap, fixtures } : { bootstrap });
    });
  }

  Scenario(
    'A loyal manager is predicted to captain their most-owned player',
    ({ Given, When, Then, And }) => {
      givenRival(Given, 0.8);
      whenPredicted(When, 'Haaland, Salah and Isak', [HAALAND, SALAH, ISAK]);
      Then(
        'the predicted captain is Haaland because they are loyal to the most-owned player',
        () => {
          expect(call.element).toBe(HAALAND);
          expect(call.reason).toBe('loyal-most-owned');
        }
      );
      And('the call is marked likely', () => {
        expect(call.confidence).toBe('likely');
      });
    }
  );

  Scenario('An injured player is never the predicted captain', ({ Given, When, Then, And }) => {
    givenRival(Given, 0.8);
    And('Haaland is injured', () => {
      injure(HAALAND);
    });
    whenPredicted(When, 'Haaland, Salah and Isak', [HAALAND, SALAH, ISAK]);
    Then('the predicted captain is Salah because they are loyal to the most-owned player', () => {
      expect(call.element).toBe(SALAH);
      expect(call.reason).toBe('loyal-most-owned');
    });
  });

  Scenario(
    'A player with no fixture is never the predicted captain',
    ({ Given, When, Then, And }) => {
      givenRival(Given, 0.8);
      And("Haaland's team has no fixture", () => {
        fixtures = [fixtureFor(20 + SALAH, 20 + ISAK)];
      });
      whenPredicted(When, 'Haaland, Salah and Isak', [HAALAND, SALAH, ISAK]);
      Then('the predicted captain is Salah because they are loyal to the most-owned player', () => {
        expect(call.element).toBe(SALAH);
        expect(call.reason).toBe('loyal-most-owned');
      });
    }
  );

  Scenario(
    "A contrarian manager is predicted to repeat last week's captain",
    ({ Given, When, Then, And }) => {
      givenRival(Given, 0.4);
      whenPredicted(When, 'Haaland, Salah and Isak', [HAALAND, SALAH, ISAK]);
      Then("the predicted captain is Isak because they repeat last week's captain", () => {
        expect(call.element).toBe(ISAK);
        expect(call.reason).toBe('repeat-last');
      });
      And('the call is marked hard to call', () => {
        expect(call.confidence).toBe('hard-to-call');
      });
    }
  );

  Scenario(
    'A contrarian manager who sold their captain gets the highest expected points',
    ({ Given, When, Then }) => {
      givenRival(Given, 0.4);
      whenPredicted(When, 'Haaland and Salah', [HAALAND, SALAH]);
      Then('the predicted captain is Salah because he has the highest expected points', () => {
        expect(call.element).toBe(SALAH);
        expect(call.reason).toBe('highest-expected');
      });
    }
  );

  Scenario('No eligible player means no prediction', ({ Given, When, Then, And }) => {
    givenRival(Given, 0.8);
    And('Haaland is injured', () => {
      injure(HAALAND);
    });
    whenPredicted(When, 'Haaland', [HAALAND]);
    Then('there is no predicted captain', () => {
      expect(call.element).toBeNull();
      expect(call.reason).toBeNull();
    });
  });
});
