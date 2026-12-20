import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type { FplBootstrapStatic, ScoreDistribution } from '@simplyfpl/types';

import { hasDistribution } from './estimate-rank';
import {
  APPROX_TOTAL_FPL_ENTRIES,
  computeRankDetails,
  estimateLiveRank,
  estimateLiveRankSmart,
  getRankedEntryCount,
} from './live-rank';
import type { LiveRankEstimate, RankDetails, RankEstimateSource } from './live-rank';

const feature = await loadFeature('./live-rank-estimate.feature');

describeFeature(feature, ({ Scenario }) => {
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
