import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type {
  FplBootstrapStatic,
  FplEntryGameweekPicks,
  FplEntryPick,
  FplLiveGameweek,
} from '@simplyfpl/types';

import {
  buildLiveLeagueTable,
  calculateLivePoints,
  formatTimeRemaining,
  getCurrentGameweek,
  getNextDeadline,
  getNextGameweek,
} from './live-rank';
import type { NextDeadline } from './live-rank';

const feature = await loadFeature('./live-rank.feature');

const EMPTY_BOOTSTRAP: FplBootstrapStatic = {
  elements: [],
  teams: [],
  events: [],
  element_types: [],
};

function makePick(element: number, position: number, multiplier: number): FplEntryPick {
  return { element, position, multiplier, is_captain: false, is_vice_captain: false };
}

function makeCaptain(element: number, position: number, multiplier: number): FplEntryPick {
  return { element, position, multiplier, is_captain: true, is_vice_captain: false };
}

function makePicks(
  chip: string | null,
  transferCost: number,
  picks: FplEntryPick[]
): FplEntryGameweekPicks {
  return {
    active_chip: chip,
    automatic_subs: [],
    entry_history: {
      event: 1,
      points: 0,
      total_points: 0,
      rank: 1,
      rank_sort: 1,
      overall_rank: 1,
      event_transfers: 0,
      event_transfers_cost: transferCost,
      points_on_bench: 0,
    },
    picks,
  };
}

function makeLive(scores: Record<number, number>): FplLiveGameweek {
  return {
    elements: Object.entries(scores).map(([id, totalPoints]) => ({
      id: Number(id),
      stats: {
        minutes: 90,
        goals_scored: 0,
        assists: 0,
        clean_sheets: 0,
        goals_conceded: 0,
        yellow_cards: 0,
        red_cards: 0,
        saves: 0,
        bonus: 0,
        bps: 0,
        total_points: totalPoints,
        clearances_blocks_interceptions: 0,
        tackles: 0,
      },
      explain: [],
    })),
  };
}

describeFeature(feature, ({ Scenario }) => {
  Scenario(
    "A captain's revised bonus and the final feed are not counted twice",
    ({ Given, When, Then, And }) => {
      let picks: FplEntryGameweekPicks;
      const totals: number[] = [];
      const before = makeLive({ 1: 8 });

      Given('a captain with 8 live points and a 4-point transfer hit', () => {
        picks = makePicks(null, 4, [makeCaptain(1, 1, 2)]);
      });

      When('provisional bonus is corrected from 3 to 1', () => {
        for (const bonus of [3, 1]) {
          totals.push(
            calculateLivePoints(picks, before, new Map([[1, { bonus, provisional: true }]]))
          );
        }
      });

      And('the official score then includes that 1 bonus point', () => {
        totals.push(
          calculateLivePoints(
            picks,
            makeLive({ 1: 9 }),
            new Map([[1, { bonus: 1, provisional: false }]])
          )
        );
      });

      Then(
        'the net totals are 18 before correction, 14 after correction and 14 when settled',
        () => {
          expect(totals).toEqual([18, 14, 14]);
        }
      );
    }
  );

  Scenario('Captain scores double in a standard squad', ({ Given, When, Then }) => {
    let picks: FplEntryGameweekPicks;
    let liveData: FplLiveGameweek;
    let result: number;

    Given('an 11-player squad where each player scores 5 points and the captain scores 10', () => {
      const scores: Record<number, number> = {};
      for (let i = 1; i <= 11; i++) scores[i] = i === 1 ? 10 : 5;
      liveData = makeLive(scores);
      picks = makePicks(null, 0, [
        makeCaptain(1, 1, 2),
        ...[2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => makePick(n, n, 1)),
      ]);
    });

    When('I calculate live points', () => {
      result = calculateLivePoints(picks, liveData);
    });

    Then('the total should be 70', () => {
      expect(result).toBe(70);
    });
  });

  Scenario('Triple Captain chip triples the captain score', ({ Given, When, Then }) => {
    let picks: FplEntryGameweekPicks;
    let liveData: FplLiveGameweek;
    let result: number;

    Given('an 11-player squad with the Triple Captain chip and a captain scoring 10', () => {
      const scores: Record<number, number> = {};
      for (let i = 1; i <= 11; i++) scores[i] = i === 1 ? 10 : 5;
      liveData = makeLive(scores);
      picks = makePicks('3xc', 0, [
        makeCaptain(1, 1, 3),
        ...[2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => makePick(n, n, 1)),
      ]);
    });

    When('I calculate live points', () => {
      result = calculateLivePoints(picks, liveData);
    });

    Then('the total should be 80', () => {
      expect(result).toBe(80);
    });
  });

  Scenario(
    'Triple Captain multiplier is read from pick.multiplier not the chip flag',
    ({ Given, When, Then }) => {
      let picks: FplEntryGameweekPicks;
      let liveData: FplLiveGameweek;
      let result: number;

      Given(
        'an 11-player squad with no active chip where the captain pick carries multiplier 3',
        () => {
          const scores: Record<number, number> = {};
          for (let i = 1; i <= 11; i++) scores[i] = i === 1 ? 10 : 5;
          liveData = makeLive(scores);
          picks = makePicks(null, 0, [
            makeCaptain(1, 1, 3),
            ...[2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => makePick(n, n, 1)),
          ]);
        }
      );

      When('I calculate live points', () => {
        result = calculateLivePoints(picks, liveData);
      });

      Then("the captain's points are tripled and the total is 80", () => {
        expect(result).toBe(80);
      });
    }
  );

  Scenario('Transfer hit is deducted from live points', ({ Given, When, Then }) => {
    let picks: FplEntryGameweekPicks;
    let liveData: FplLiveGameweek;
    let result: number;

    Given('an 11-player squad scoring 50 gross points with a 4-point transfer hit', () => {
      const scores: Record<number, number> = {};
      for (let i = 1; i <= 11; i++) scores[i] = i === 1 ? 5 : 4;
      liveData = makeLive(scores);
      picks = makePicks(null, 4, [
        makeCaptain(1, 1, 2),
        ...[2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => makePick(n, n, 1)),
      ]);
    });

    When('I calculate live points', () => {
      result = calculateLivePoints(picks, liveData);
    });

    Then('the net total should be 46', () => {
      expect(result).toBe(46);
    });
  });

  Scenario('Bench Boost chip counts all 15 players', ({ Given, When, Then }) => {
    let picks: FplEntryGameweekPicks;
    let liveData: FplLiveGameweek;
    let result: number;

    Given('15 players each scoring 5 points with Bench Boost chip active', () => {
      const scores: Record<number, number> = {};
      for (let i = 1; i <= 15; i++) scores[i] = 5;
      liveData = makeLive(scores);
      picks = makePicks('bboost', 0, [
        makePick(1, 1, 1),
        ...[2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => makePick(n, n, 1)),
        ...[12, 13, 14, 15].map((n) => makePick(n, n, 1)),
      ]);
    });

    When('I calculate live points', () => {
      result = calculateLivePoints(picks, liveData);
    });

    Then('the total should be 75', () => {
      expect(result).toBe(75);
    });
  });

  Scenario('Build live league table sorts by points descending', ({ Given, When, Then }) => {
    let tableResult: ReturnType<typeof buildLiveLeagueTable>;

    Given('three managers with live points of 60, 40, and 50', () => {});

    When('I build the live league table', () => {
      const scores60: Record<number, number> = {};
      const scores40: Record<number, number> = {};
      const scores50: Record<number, number> = {};
      for (let i = 1; i <= 11; i++) {
        scores60[i + 100] = i === 1 ? 20 : 4;
        scores40[i + 200] = i === 1 ? 0 : 4;
        scores50[i + 300] = i === 1 ? 10 : 4;
      }
      const liveData = makeLive({ ...scores60, ...scores40, ...scores50 });
      const entries = [
        {
          entryId: 1,
          entryName: 'Alpha FC',
          playerName: 'Alice',
          previousRank: 2,
          picks: makePicks(null, 0, [
            makeCaptain(101, 1, 2),
            ...[2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => makePick(101 + n, n, 1)),
          ]),
        },
        {
          entryId: 2,
          entryName: 'Beta FC',
          playerName: 'Bob',
          previousRank: 1,
          picks: makePicks(null, 0, [
            makeCaptain(201, 1, 2),
            ...[2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => makePick(201 + n, n, 1)),
          ]),
        },
        {
          entryId: 3,
          entryName: 'Gamma FC',
          playerName: 'Carol',
          previousRank: 3,
          picks: makePicks(null, 0, [
            makeCaptain(301, 1, 2),
            ...[2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => makePick(301 + n, n, 1)),
          ]),
        },
      ];
      tableResult = buildLiveLeagueTable(entries, liveData, EMPTY_BOOTSTRAP);
    });

    Then('the managers should be ranked first, third, and second', () => {
      expect(tableResult[0]?.entryId).toBe(1);
      expect(tableResult[1]?.entryId).toBe(3);
      expect(tableResult[2]?.entryId).toBe(2);
    });
  });

  Scenario('Managers level on live points share a rank', ({ Given, When, Then, And }) => {
    let tableResult: ReturnType<typeof buildLiveLeagueTable>;

    Given('two managers level on 5 live points and a third on 1', () => {});

    When('I build the live league table', () => {
      const entry = (entryId: number, previousRank: number) => ({
        entryId,
        entryName: `Alias ${entryId} XI`,
        playerName: `Manager ${entryId}`,
        previousRank,
        picks: makePicks(null, 0, [makePick(entryId, 1, 1)]),
      });
      tableResult = buildLiveLeagueTable(
        [entry(3, 3), entry(2, 1), entry(1, 2)],
        makeLive({ 1: 5, 2: 5, 3: 1 }),
        EMPTY_BOOTSTRAP
      );
    });

    Then('the live ranks are 1, 1 and 3', () => {
      expect(tableResult.map((row) => row.livePoints)).toEqual([5, 5, 1]);
      expect(tableResult.map((row) => row.liveRank)).toEqual([1, 1, 3]);
    });

    And('movement is measured against the shared rank', () => {
      const movement = new Map(tableResult.map((row) => [row.entryId, row.rankMovement]));
      expect(movement.get(1)).toBe(1);
      expect(movement.get(2)).toBe(0);
      expect(movement.get(3)).toBe(0);
    });
  });

  Scenario('Get current gameweek from bootstrap data', ({ Given, When, Then }) => {
    let gwResult: number | null;
    const bootstrap: FplBootstrapStatic = {
      elements: [],
      teams: [],
      element_types: [],
      events: [
        {
          id: 1,
          name: 'Gameweek 1',
          deadline_time: '2025-08-15T17:30:00Z',
          is_current: true,
          is_next: false,
          is_previous: false,
          average_entry_score: 52,
          highest_score: null,
          finished: false,
        },
      ],
    };

    Given('bootstrap data with gameweek 1 marked as current', () => {});

    When('I get the current gameweek', () => {
      gwResult = getCurrentGameweek(bootstrap);
    });

    Then('it should return 1', () => {
      expect(gwResult).toBe(1);
    });
  });

  Scenario('Get next gameweek from bootstrap data', ({ Given, When, Then }) => {
    let gwResult: number | null;
    const bootstrap: FplBootstrapStatic = {
      elements: [],
      teams: [],
      element_types: [],
      events: [
        {
          id: 1,
          name: 'Gameweek 1',
          deadline_time: '2025-08-15T17:30:00Z',
          is_current: true,
          is_next: false,
          is_previous: false,
          average_entry_score: 52,
          highest_score: null,
          finished: false,
        },
        {
          id: 2,
          name: 'Gameweek 2',
          deadline_time: '2025-08-22T17:30:00Z',
          is_current: false,
          is_next: true,
          is_previous: false,
          average_entry_score: 0,
          highest_score: null,
          finished: false,
        },
      ],
    };

    Given('bootstrap data with gameweek 2 marked as next', () => {});

    When('I get the next gameweek', () => {
      gwResult = getNextGameweek(bootstrap);
    });

    Then('it should return 2', () => {
      expect(gwResult).toBe(2);
    });
  });

  Scenario('Get the next gameweek deadline from bootstrap data', ({ Given, When, Then }) => {
    let result: NextDeadline | null = null;
    const bootstrap: FplBootstrapStatic = {
      elements: [],
      teams: [],
      element_types: [],
      events: [
        {
          id: 1,
          name: 'Gameweek 1',
          deadline_time: '2025-08-15T17:30:00Z',
          is_current: true,
          is_next: false,
          is_previous: false,
          average_entry_score: 52,
          highest_score: null,
          finished: false,
        },
        {
          id: 2,
          name: 'Gameweek 2',
          deadline_time: '2025-08-22T17:30:00Z',
          is_current: false,
          is_next: true,
          is_previous: false,
          average_entry_score: 0,
          highest_score: null,
          finished: false,
        },
      ],
    };

    Given('bootstrap data with gameweek 2 as next and deadline "2025-08-22T17:30:00Z"', () => {});

    When('I get the next deadline', () => {
      result = getNextDeadline(bootstrap);
    });

    Then('it should return event 2 with deadline "2025-08-22T17:30:00Z"', () => {
      expect(result).toEqual({ event: 2, deadlineTime: '2025-08-22T17:30:00Z' });
    });
  });

  Scenario('No next deadline at the end of the season', ({ Given, When, Then }) => {
    let result: NextDeadline | null = null;
    const bootstrap: FplBootstrapStatic = {
      elements: [],
      teams: [],
      element_types: [],
      events: [
        {
          id: 38,
          name: 'Gameweek 38',
          deadline_time: '2026-05-23T15:00:00Z',
          is_current: true,
          is_next: false,
          is_previous: false,
          average_entry_score: 40,
          highest_score: null,
          finished: false,
        },
      ],
    };

    Given('bootstrap data with no next gameweek', () => {});

    When('I get the next deadline', () => {
      result = getNextDeadline(bootstrap);
    });

    Then('it should return nothing', () => {
      expect(result).toBeNull();
    });
  });

  Scenario('Format days and hours remaining', ({ Given, When, Then }) => {
    let ms = 0;
    let label = '';

    Given('2 days 4 hours and 30 minutes remain', () => {
      ms = (2 * 86_400 + 4 * 3_600 + 30 * 60) * 1000;
    });

    When('I format the time remaining', () => {
      label = formatTimeRemaining(ms);
    });

    Then('it should read "2d 4h"', () => {
      expect(label).toBe('2d 4h');
    });
  });

  Scenario('Format hours and minutes remaining', ({ Given, When, Then }) => {
    let ms = 0;
    let label = '';

    Given('4 hours 32 minutes and 10 seconds remain', () => {
      ms = (4 * 3_600 + 32 * 60 + 10) * 1000;
    });

    When('I format the time remaining', () => {
      label = formatTimeRemaining(ms);
    });

    Then('it should read "4h 32m"', () => {
      expect(label).toBe('4h 32m');
    });
  });

  Scenario('Format minutes and seconds remaining', ({ Given, When, Then }) => {
    let ms = 0;
    let label = '';

    Given('12 minutes and 30 seconds remain', () => {
      ms = (12 * 60 + 30) * 1000;
    });

    When('I format the time remaining', () => {
      label = formatTimeRemaining(ms);
    });

    Then('it should read "12m 30s"', () => {
      expect(label).toBe('12m 30s');
    });
  });

  Scenario('A passed deadline reads as closed', ({ Given, When, Then }) => {
    let ms = 0;
    let label = '';

    Given('the deadline has already passed', () => {
      ms = -5_000;
    });

    When('I format the time remaining', () => {
      label = formatTimeRemaining(ms);
    });

    Then('it should read "closed"', () => {
      expect(label).toBe('closed');
    });
  });
});
