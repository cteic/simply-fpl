import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { describe, expect, it } from 'vitest';

import type {
  FplBootstrapStatic,
  FplEntryGameweekPicks,
  FplEntryPick,
  FplLiveGameweek,
  ScoreDistribution,
} from '@simplyfpl/types';

import { hasDistribution } from './estimate-rank';
import {
  APPROX_TOTAL_FPL_ENTRIES,
  buildLiveLeagueTable,
  calculateLivePoints,
  computeRankDetails,
  estimateLiveRank,
  estimateLiveRankSmart,
  formatTimeRemaining,
  getCurrentGameweek,
  getNextDeadline,
  getNextGameweek,
  getRankedEntryCount,
} from './live-rank';
import type { LiveRankEstimate, NextDeadline, RankDetails, RankEstimateSource } from './live-rank';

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

  Scenario('Live rank estimate moves up when scoring above average', ({ Given, When, Then }) => {
    let estimate: ReturnType<typeof estimateLiveRank>;
    let preGwRank = 0;
    let avgScore = 0;
    let livePoints = 0;

    Given('my pre-gameweek rank is 100000 and the average score is 30', () => {
      preGwRank = 100000;
      avgScore = 30;
    });

    When('I score 50 live points', () => {
      livePoints = 50;
      estimate = estimateLiveRank(preGwRank, livePoints, avgScore);
    });

    Then('the live rank estimate is 86000 with movement up 14000', () => {
      expect(estimate.liveRank).toBe(86000);
      expect(estimate.movement).toBe(14000);
      expect(estimate.direction).toBe('up');
    });
  });

  Scenario('Live rank estimate moves down when scoring below average', ({ Given, When, Then }) => {
    let estimate: ReturnType<typeof estimateLiveRank>;
    let preGwRank = 0;
    let avgScore = 0;
    let livePoints = 0;

    Given('my pre-gameweek rank is 100000 and the average score is 50', () => {
      preGwRank = 100000;
      avgScore = 50;
    });

    When('I score 30 live points', () => {
      livePoints = 30;
      estimate = estimateLiveRank(preGwRank, livePoints, avgScore);
    });

    Then('the live rank estimate is 114000 with movement down 14000', () => {
      expect(estimate.liveRank).toBe(114000);
      expect(estimate.movement).toBe(-14000);
      expect(estimate.direction).toBe('down');
    });
  });

  Scenario('Live rank estimate clamps to 1 at the top', ({ Given, When, Then }) => {
    let estimate: ReturnType<typeof estimateLiveRank>;
    let preGwRank = 0;
    let avgScore = 0;
    let livePoints = 0;

    Given('my pre-gameweek rank is 500 and the average score is 30', () => {
      preGwRank = 500;
      avgScore = 30;
    });

    When('I score 100 live points', () => {
      livePoints = 100;
      estimate = estimateLiveRank(preGwRank, livePoints, avgScore);
    });

    Then('the live rank estimate is 1 with movement up 49000', () => {
      expect(estimate.liveRank).toBe(1);
      expect(estimate.movement).toBe(49000);
      expect(estimate.direction).toBe('up');
    });
  });

  Scenario(
    'Rank details derive pre-subs and post-subs ranks with change percent',
    ({ Given, When, Then }) => {
      let preGwRank = 0;
      let avgScore = 0;
      let details: RankDetails | null = null;

      Given('my pre-gameweek rank is 100000 and the average score is 30', () => {
        preGwRank = 100000;
        avgScore = 30;
      });

      When('I compute rank details with 50 live points and 58 post-subs points', () => {
        details = computeRankDetails({
          preGwRank,
          livePoints: 50,
          postSubsPoints: 58,
          avgEntryScore: avgScore,
        });
      });

      Then(
        'the old rank is 100000, pre-subs rank 86000, post-subs rank 80400 and change 19.6 percent',
        () => {
          if (details === null) throw new Error('expected rank details');
          expect(details.oldRank).toBe(100000);
          expect(details.preSubsRank).toBe(86000);
          expect(details.postSubsRank).toBe(80400);
          expect(details.changePct).toBeCloseTo(19.6, 5);
        }
      );
    }
  );

  Scenario('Rank details are unavailable without a pre-gameweek rank', ({ Given, When, Then }) => {
    let preGwRank = 0;
    let avgScore = 0;
    let details: RankDetails | null = null;

    Given('my pre-gameweek rank is 0 and the average score is 30', () => {
      preGwRank = 0;
      avgScore = 30;
    });

    When('I compute rank details with 50 live points and 58 post-subs points', () => {
      details = computeRankDetails({
        preGwRank,
        livePoints: 50,
        postSubsPoints: 58,
        avgEntryScore: avgScore,
      });
    });

    Then('there are no rank details', () => {
      expect(details).toBeNull();
    });
  });

  Scenario(
    'Season-mismatch bootstrap triggers live-cohort aggregate over captured distribution',
    ({ Given, And, When, Then }) => {
      let liveAggregate: ScoreDistribution;
      let bootstrap: FplBootstrapStatic;
      let estimate: LiveRankEstimate;

      Given('a captured GW1 distribution from season 2025', () => {
        expect(hasDistribution(1, 'overall')).toBe(true);
      });

      And('a live cohort score distribution with mean 60 for season 2026', () => {
        liveAggregate = {
          sampleSize: 500,
          min: 20,
          max: 110,
          mean: 60,
          median: 60,
          percentiles: {
            p1: 28,
            p5: 35,
            p10: 39,
            p25: 46,
            p50: 60,
            p75: 72,
            p90: 80,
            p95: 85,
            p99: 95,
          },
          histogram: [{ min: 55, max: 60, count: 500 }],
        };
      });

      And('a bootstrap showing GW1 deadline in August 2026', () => {
        bootstrap = {
          elements: [],
          teams: [],
          element_types: [],
          events: [
            {
              id: 1,
              name: 'Gameweek 1',
              deadline_time: '2026-08-15T17:30:00Z',
              is_current: true,
              is_next: false,
              is_previous: false,
              average_entry_score: 60,
              highest_score: null,
              finished: false,
            },
          ],
        };
      });

      When('I call estimateLiveRankSmart with gw 1 and the live aggregate', () => {
        estimate = estimateLiveRankSmart(
          { gw: 1, preGwRank: 5_000_000, livePoints: 70, avgEntryScore: 60 },
          { liveAggregate, bootstrap }
        );
      });

      Then('the estimate source is "live-cohort"', () => {
        expect(estimate.source).toBe('live-cohort' satisfies RankEstimateSource);
      });
    }
  );

  Scenario('Same-season bootstrap uses the captured distribution', ({ Given, And, When, Then }) => {
    let bootstrap: FplBootstrapStatic;
    let estimate: LiveRankEstimate;

    Given('a captured GW1 distribution from season 2025', () => {
      expect(hasDistribution(1, 'overall')).toBe(true);
    });

    And('a bootstrap showing GW1 deadline in August 2025', () => {
      bootstrap = {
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
            average_entry_score: 54,
            highest_score: null,
            finished: false,
          },
        ],
      };
    });

    When('I call estimateLiveRankSmart with gw 1 and no live aggregate', () => {
      estimate = estimateLiveRankSmart(
        { gw: 1, preGwRank: 5_000_000, livePoints: 70, avgEntryScore: 54 },
        {
          bootstrap,
          useDistributionModel: true,
        }
      );
    });

    Then('the estimate source is "captured-same-season"', () => {
      expect(estimate.source).toBe('captured-same-season' satisfies RankEstimateSource);
    });
  });

  Scenario(
    'Season-mismatch without live aggregate falls to prior-season-scaled',
    ({ Given, And, When, Then }) => {
      let bootstrap: FplBootstrapStatic;
      let estimate: LiveRankEstimate;

      Given('a captured GW1 distribution from season 2025', () => {
        expect(hasDistribution(1, 'overall')).toBe(true);
      });

      And('a bootstrap showing GW1 deadline in August 2026', () => {
        bootstrap = {
          elements: [],
          teams: [],
          element_types: [],
          events: [
            {
              id: 1,
              name: 'Gameweek 1',
              deadline_time: '2026-08-15T17:30:00Z',
              is_current: true,
              is_next: false,
              is_previous: false,
              average_entry_score: 60,
              highest_score: null,
              finished: false,
            },
          ],
        };
      });

      When('I call estimateLiveRankSmart with gw 1 and no live aggregate', () => {
        estimate = estimateLiveRankSmart(
          { gw: 1, preGwRank: 5_000_000, livePoints: 70, avgEntryScore: 60 },
          {
            bootstrap,
            useDistributionModel: true,
          }
        );
      });

      Then('the estimate source is "captured-prior-season-scaled"', () => {
        expect(estimate.source).toBe('captured-prior-season-scaled' satisfies RankEstimateSource);
      });
    }
  );

  Scenario(
    "The rank denominator comes from the gameweek's own ranked_count",
    ({ Given, When, Then }) => {
      let bootstrap: FplBootstrapStatic;
      let count = 0;

      Given('a bootstrap whose current gameweek reports 11261396 ranked entries', () => {
        bootstrap = {
          elements: [],
          teams: [],
          element_types: [],
          events: [
            {
              id: 11,
              name: 'Gameweek 11',
              deadline_time: '2026-11-08T17:30:00Z',
              is_current: true,
              is_next: false,
              is_previous: false,
              average_entry_score: 35,
              highest_score: null,
              finished: false,
              ranked_count: 11_261_396,
            },
          ],
        };
      });

      When('I read the ranked entry count', () => {
        count = getRankedEntryCount(bootstrap);
      });

      Then('it is 11261396 rather than the hardcoded approximation', () => {
        expect(count).toBe(11_261_396);
        expect(count).not.toBe(APPROX_TOTAL_FPL_ENTRIES);
      });
    }
  );

  Scenario(
    'The rank denominator falls back when FPL omits ranked_count',
    ({ Given, When, Then }) => {
      let bootstrap: FplBootstrapStatic;
      let count = 0;

      Given('a bootstrap whose events carry no ranked_count', () => {
        bootstrap = {
          elements: [],
          teams: [],
          element_types: [],
          events: [
            {
              id: 11,
              name: 'Gameweek 11',
              deadline_time: '2026-11-08T17:30:00Z',
              is_current: true,
              is_next: false,
              is_previous: false,
              average_entry_score: 35,
              highest_score: null,
              finished: false,
            },
          ],
        };
      });

      When('I read the ranked entry count', () => {
        count = getRankedEntryCount(bootstrap);
      });

      Then('it is the hardcoded approximation', () => {
        expect(count).toBe(APPROX_TOTAL_FPL_ENTRIES);
      });
    }
  );

  Scenario(
    'No captured distribution and no live aggregate falls to flat heuristic',
    ({ Given, When, Then }) => {
      let estimate: LiveRankEstimate;

      Given('no captured distribution exists for gw 999', () => {
        expect(hasDistribution(999, 'overall')).toBe(false);
      });

      When('I call estimateLiveRankSmart for gw 999 with no live aggregate', () => {
        estimate = estimateLiveRankSmart({
          gw: 999,
          preGwRank: 100_000,
          livePoints: 50,
          avgEntryScore: 30,
        });
      });

      Then('the estimate source is "flat-heuristic"', () => {
        expect(estimate.source).toBe('flat-heuristic' satisfies RankEstimateSource);
      });
    }
  );
});

describe('estimateLiveRankSmart', () => {
  it('uses the captured distribution when one exists for the gw', () => {
    const flat = estimateLiveRank(5_000_000, 75, 50);
    const smart = estimateLiveRankSmart(
      { gw: 1, preGwRank: 5_000_000, livePoints: 75, avgEntryScore: 50 },
      { useDistributionModel: true }
    );
    expect(smart.liveRank).not.toBe(flat.liveRank);
    expect(smart.liveRank).toBeGreaterThanOrEqual(1);
    expect(smart.liveRank).toBeLessThanOrEqual(APPROX_TOTAL_FPL_ENTRIES);
  });

  it('scales the estimate by the gameweek ranked_count when bootstrap carries one', () => {
    const events = (rankedCount?: number) => [
      {
        id: 1,
        name: 'Gameweek 1',
        deadline_time: '2025-08-15T17:30:00Z',
        is_current: true,
        is_next: false,
        is_previous: false,
        average_entry_score: 50,
        highest_score: null,
        finished: false,
        ...(rankedCount === undefined ? {} : { ranked_count: rankedCount }),
      },
    ];
    const withCount = estimateLiveRankSmart(
      { gw: 1, preGwRank: 5_000_000, livePoints: 75, avgEntryScore: 50 },
      {
        bootstrap: { elements: [], teams: [], element_types: [], events: events(5_500_000) },
        useDistributionModel: true,
      }
    );
    const withoutCount = estimateLiveRankSmart(
      { gw: 1, preGwRank: 5_000_000, livePoints: 75, avgEntryScore: 50 },
      {
        bootstrap: { elements: [], teams: [], element_types: [], events: events() },
        useDistributionModel: true,
      }
    );
    expect(withCount.liveRank).toBeLessThan(withoutCount.liveRank);
    expect(withCount.liveRank).toBeLessThanOrEqual(5_500_000);
  });

  it('falls back to flat-700 when no distribution exists for the gw', () => {
    const flat = estimateLiveRank(100_000, 50, 30);
    const smart = estimateLiveRankSmart({
      gw: 999,
      preGwRank: 100_000,
      livePoints: 50,
      avgEntryScore: 30,
    });
    expect(smart).toEqual(flat);
  });

  it('a higher score yields a better (smaller) rank for the same pre-gw rank', () => {
    const lowScore = estimateLiveRankSmart(
      { gw: 1, preGwRank: 5_000_000, livePoints: 40, avgEntryScore: 50 },
      {
        useDistributionModel: true,
      }
    );
    const highScore = estimateLiveRankSmart(
      { gw: 1, preGwRank: 5_000_000, livePoints: 90, avgEntryScore: 50 },
      {
        useDistributionModel: true,
      }
    );
    expect(highScore.liveRank).toBeLessThan(lowScore.liveRank);
  });

  it('ignores a captured distribution unless the caller opts in', () => {
    const flat = estimateLiveRank(5_000_000, 75, 50);
    const defaulted = estimateLiveRankSmart({
      gw: 1,
      preGwRank: 5_000_000,
      livePoints: 75,
      avgEntryScore: 50,
    });
    expect(hasDistribution(1, 'overall')).toBe(true);
    expect(defaulted).toEqual(flat);
    expect(defaulted.source).toBe('flat-heuristic' satisfies RankEstimateSource);
  });

  it('respects a totalEntries override', () => {
    const small = estimateLiveRankSmart(
      { gw: 1, preGwRank: 50_000, livePoints: 70, avgEntryScore: 50 },
      {
        totalEntries: 100_000,
        useDistributionModel: true,
      }
    );
    const large = estimateLiveRankSmart(
      { gw: 1, preGwRank: 5_000_000, livePoints: 70, avgEntryScore: 50 },
      {
        totalEntries: 10_000_000,
        useDistributionModel: true,
      }
    );
    expect(small.liveRank).toBeLessThanOrEqual(100_000);
    expect(large.liveRank).toBeLessThanOrEqual(10_000_000);
    expect(large.liveRank).toBeGreaterThan(small.liveRank);
  });
});

describe('computeRankDetails with gw arg', () => {
  it('uses the smart estimator when gw points at a captured distribution', () => {
    const flat = computeRankDetails({
      preGwRank: 2_000_000,
      livePoints: 75,
      postSubsPoints: 80,
      avgEntryScore: 50,
    });
    const smart = computeRankDetails(
      { preGwRank: 2_000_000, livePoints: 75, postSubsPoints: 80, avgEntryScore: 50, gw: 1 },
      {
        useDistributionModel: true,
      }
    );
    expect(smart).not.toBeNull();
    expect(flat).not.toBeNull();
    if (smart && flat) {
      expect(smart.preSubsRank).not.toBe(flat.preSubsRank);
    }
  });

  it('omitting gw keeps the original flat-700 behavior', () => {
    const result = computeRankDetails({
      preGwRank: 100_000,
      livePoints: 50,
      postSubsPoints: 58,
      avgEntryScore: 30,
    });
    expect(result?.preSubsRank).toBe(86_000);
    expect(result?.postSubsRank).toBe(80_400);
  });
});
