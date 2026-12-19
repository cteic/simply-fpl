import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type { FplEntryGameweekPicks, FplEntryPick, FplLiveGameweek } from '@simplyfpl/types';

import { estimateLiveRankFromCurve } from './live-rank';
import { buildRankCurve } from './rank-curve';
import { simulateWhatIf } from './what-if-simulator';
import type { RankForPoints, WhatIfResult } from './what-if-simulator';

const feature = await loadFeature('./what-if-simulator.feature');

const PRE_GW_RANK = 100_000;
const AVG_ENTRY_SCORE = 30;

function makePick(element: number, position: number, multiplier: number): FplEntryPick {
  return { element, position, multiplier, is_captain: false, is_vice_captain: false };
}

function makeCaptain(element: number, position: number, multiplier: number): FplEntryPick {
  return { element, position, multiplier, is_captain: true, is_vice_captain: false };
}

function makePicks(chip: string | null, picks: FplEntryPick[]): FplEntryGameweekPicks {
  return {
    active_chip: chip,
    automatic_subs: [],
    entry_history: {
      event: 1,
      points: 0,
      total_points: 0,
      rank: 1,
      rank_sort: 1,
      overall_rank: PRE_GW_RANK,
      event_transfers: 0,
      event_transfers_cost: 0,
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

// Salah captain on 4, Haaland on 12, nine others on 2: 38 points live.
function captainSwapSetup(): { picks: FplEntryGameweekPicks; liveGw: FplLiveGameweek } {
  const scores: Record<number, number> = { 1: 4, 2: 12 };
  for (let i = 3; i <= 11; i++) scores[i] = 2;
  return {
    liveGw: makeLive(scores),
    picks: makePicks(null, [
      makeCaptain(1, 1, 2),
      makePick(2, 2, 1),
      ...[3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => makePick(n, n, 1)),
    ]),
  };
}

const CAPTAIN_SWAP_LIVE_POINTS = 4 * 2 + 12 + 9 * 2;
const PRE_GW_TOTAL = 500;

// A steep curve: each point around 500 is worth 5000 places.
function steepCurveEstimator(): RankForPoints {
  const samples = Array.from({ length: 41 }, (_, i) => ({
    totalPoints: 480 + i,
    rank: PRE_GW_RANK + (20 - i) * 5_000,
  }));
  const curve = buildRankCurve({ gw: 0, rankedCount: 10_000_000, samples, builtAt: 'test' });
  if (!curve) throw new Error('curve did not build');
  return (livePoints) =>
    estimateLiveRankFromCurve({
      curve,
      preGwTotal: PRE_GW_TOTAL,
      livePoints,
      fieldLiveAverage: AVG_ENTRY_SCORE,
      preGwRank: PRE_GW_RANK,
    });
}

describeFeature(feature, ({ Scenario }) => {
  Scenario(
    'Transferring in Haaland as captain to replace captain Salah increases total by 16 points',
    ({ Given, And, When, Then }) => {
      let picks: FplEntryGameweekPicks;
      let liveGw: FplLiveGameweek;
      let currentLivePoints: number;
      let result: WhatIfResult | null;

      Given(
        'a live gameweek where Salah is captain scoring 4 points and the rest of the XI each score 2',
        () => {
          const scores: Record<number, number> = { 1: 4 };
          for (let i = 2; i <= 11; i++) scores[i] = 2;
          liveGw = makeLive(scores);
          picks = makePicks(null, [
            makeCaptain(1, 1, 2),
            ...[2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => makePick(n, n, 1)),
          ]);
          currentLivePoints = 4 * 2 + 10 * 2;
        }
      );

      And('Haaland is available in bootstrap scoring 12 points live', () => {
        const scores = {
          ...Object.fromEntries(liveGw.elements.map((e) => [e.id, e.stats.total_points])),
          100: 12,
        };
        liveGw = makeLive(scores);
      });

      When('I simulate a transfer swap from Salah to Haaland', () => {
        result = simulateWhatIf({
          picks,
          liveGw,
          swap: { type: 'transfer', from: 1, to: 100 },
          preGwRank: PRE_GW_RANK,
          avgEntryScore: AVG_ENTRY_SCORE,
          currentLivePoints,
        });
      });

      Then('the simulated total increases by 16 points', () => {
        expect(result).not.toBeNull();
        expect(result?.deltaPoints).toBe(16);
      });

      And('the estimated rank improves', () => {
        expect(result?.deltaRank).toBeGreaterThan(0);
      });
    }
  );

  Scenario(
    'Swapping captain from Salah to Haaland when both are in the XI increases total by 8 points',
    ({ Given, When, Then, And }) => {
      let picks: FplEntryGameweekPicks;
      let liveGw: FplLiveGameweek;
      let currentLivePoints: number;
      let result: WhatIfResult | null;

      Given(
        'a live gameweek where Salah is captain scoring 4 points and Haaland is also in the XI scoring 12 points and the remaining 9 each score 2',
        () => {
          const scores: Record<number, number> = { 1: 4, 2: 12 };
          for (let i = 3; i <= 11; i++) scores[i] = 2;
          liveGw = makeLive(scores);
          picks = makePicks(null, [
            makeCaptain(1, 1, 2),
            makePick(2, 2, 1),
            ...[3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => makePick(n, n, 1)),
          ]);
          currentLivePoints = 4 * 2 + 12 + 9 * 2;
        }
      );

      When('I simulate a captain swap from Salah to Haaland', () => {
        result = simulateWhatIf({
          picks,
          liveGw,
          swap: { type: 'captain', from: 1, to: 2 },
          preGwRank: PRE_GW_RANK,
          avgEntryScore: AVG_ENTRY_SCORE,
          currentLivePoints,
        });
      });

      Then('the simulated total increases by 8 points', () => {
        expect(result).not.toBeNull();
        expect(result?.deltaPoints).toBe(8);
      });

      And('the estimated rank improves', () => {
        expect(result?.deltaRank).toBeGreaterThan(0);
      });
    }
  );

  Scenario('Captain not in starting XI returns no result', ({ Given, When, Then }) => {
    let picks: FplEntryGameweekPicks;
    let liveGw: FplLiveGameweek;
    let result: WhatIfResult | null;

    Given('a live gameweek where the captain is on the bench at position 12', () => {
      const scores: Record<number, number> = {};
      for (let i = 1; i <= 15; i++) scores[i] = 5;
      liveGw = makeLive(scores);
      picks = makePicks(null, [
        ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => makePick(n, n, 1)),
        makeCaptain(12, 12, 2),
        makePick(13, 13, 1),
        makePick(14, 14, 1),
        makePick(15, 15, 1),
      ]);
    });

    When('I simulate a captain swap targeting that bench player', () => {
      result = simulateWhatIf({
        picks,
        liveGw,
        swap: { type: 'captain', from: 12, to: 1 },
        preGwRank: PRE_GW_RANK,
        avgEntryScore: AVG_ENTRY_SCORE,
        currentLivePoints: 55,
      });
    });

    Then('the simulation result is null', () => {
      expect(result).toBeNull();
    });
  });

  Scenario(
    'Swapping a bench player out via transfer returns no result',
    ({ Given, When, Then }) => {
      let picks: FplEntryGameweekPicks;
      let liveGw: FplLiveGameweek;
      let result: WhatIfResult | null;

      Given('a live gameweek with a normal starting XI', () => {
        const scores: Record<number, number> = {};
        for (let i = 1; i <= 15; i++) scores[i] = 5;
        liveGw = makeLive(scores);
        picks = makePicks(null, [
          makeCaptain(1, 1, 2),
          ...[2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => makePick(n, n, 1)),
          ...[12, 13, 14, 15].map((n) => makePick(n, n, 1)),
        ]);
      });

      When('I simulate a transfer of a player at bench position 12', () => {
        result = simulateWhatIf({
          picks,
          liveGw,
          swap: { type: 'transfer', from: 12, to: 100 },
          preGwRank: PRE_GW_RANK,
          avgEntryScore: AVG_ENTRY_SCORE,
          currentLivePoints: 55,
        });
      });

      Then('the simulation result is null', () => {
        expect(result).toBeNull();
      });
    }
  );

  Scenario('Swapping a player with themselves returns no result', ({ Given, When, Then }) => {
    let picks: FplEntryGameweekPicks;
    let liveGw: FplLiveGameweek;
    let result: WhatIfResult | null;

    Given('a live gameweek with a normal starting XI and Salah as captain', () => {
      const scores: Record<number, number> = {};
      for (let i = 1; i <= 11; i++) scores[i] = 5;
      liveGw = makeLive(scores);
      picks = makePicks(null, [
        makeCaptain(1, 1, 2),
        ...[2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => makePick(n, n, 1)),
      ]);
    });

    When('I simulate a captain swap from Salah to Salah', () => {
      result = simulateWhatIf({
        picks,
        liveGw,
        swap: { type: 'captain', from: 1, to: 1 },
        preGwRank: PRE_GW_RANK,
        avgEntryScore: AVG_ENTRY_SCORE,
        currentLivePoints: 55,
      });
    });

    Then('the simulation result is null', () => {
      expect(result).toBeNull();
    });
  });

  Scenario(
    'Triple Captain chip uses 3x multiplier for the new captain',
    ({ Given, When, Then }) => {
      let picks: FplEntryGameweekPicks;
      let liveGw: FplLiveGameweek;
      let currentLivePoints: number;
      let result: WhatIfResult | null;

      Given(
        'a live gameweek with Triple Captain chip active where Salah is captain scoring 6 points and Haaland is in the XI scoring 12 points and the remaining 9 each score 2',
        () => {
          const scores: Record<number, number> = { 1: 6, 2: 12 };
          for (let i = 3; i <= 11; i++) scores[i] = 2;
          liveGw = makeLive(scores);
          picks = makePicks('3xc', [
            makeCaptain(1, 1, 3),
            makePick(2, 2, 1),
            ...[3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => makePick(n, n, 1)),
          ]);
          currentLivePoints = 6 * 3 + 12 + 9 * 2;
        }
      );

      When('I simulate a captain swap from Salah to Haaland', () => {
        result = simulateWhatIf({
          picks,
          liveGw,
          swap: { type: 'captain', from: 1, to: 2 },
          preGwRank: PRE_GW_RANK,
          avgEntryScore: AVG_ENTRY_SCORE,
          currentLivePoints,
        });
      });

      Then('the simulated total increases by 12 points', () => {
        expect(result).not.toBeNull();
        expect(result?.deltaPoints).toBe(12);
      });
    }
  );

  Scenario('Gameweek not yet started produces zero delta', ({ Given, When, Then }) => {
    let picks: FplEntryGameweekPicks;
    let liveGw: FplLiveGameweek;
    let result: WhatIfResult | null;

    Given('a live gameweek where no player has scored any points yet and Salah is captain', () => {
      const scores: Record<number, number> = {};
      for (let i = 1; i <= 11; i++) scores[i] = 0;
      liveGw = makeLive(scores);
      picks = makePicks(null, [
        makeCaptain(1, 1, 2),
        ...[2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => makePick(n, n, 1)),
      ]);
    });

    When(
      'I simulate a captain swap from Salah to a different XI player who also has 0 points',
      () => {
        result = simulateWhatIf({
          picks,
          liveGw,
          swap: { type: 'captain', from: 1, to: 2 },
          preGwRank: PRE_GW_RANK,
          avgEntryScore: AVG_ENTRY_SCORE,
          currentLivePoints: 0,
        });
      }
    );

    Then('the delta points is 0', () => {
      expect(result).not.toBeNull();
      expect(result?.deltaPoints).toBe(0);
    });
  });

  Scenario(
    'A captain change is priced by the live-rank curve when one is supplied',
    ({ Given, And, When, Then }) => {
      let setup: ReturnType<typeof captainSwapSetup>;
      let rankForPoints: RankForPoints;
      let result: WhatIfResult | null = null;

      Given('Salah is captain on 4 points and Haaland is in the XI on 12 points', () => {
        setup = captainSwapSetup();
      });
      And(
        'the live rank comes from a points-to-rank curve where 8 points is worth 40000 places',
        () => {
          rankForPoints = steepCurveEstimator();
        }
      );
      When('I simulate a captain swap from Salah to Haaland with that curve', () => {
        result = simulateWhatIf({
          ...setup,
          swap: { type: 'captain', from: 1, to: 2 },
          preGwRank: PRE_GW_RANK,
          avgEntryScore: AVG_ENTRY_SCORE,
          currentLivePoints: CAPTAIN_SWAP_LIVE_POINTS,
          rankForPoints,
        });
      });
      Then('the estimated rank improves by 40000 places, not the flat 5600', () => {
        expect(result?.deltaPoints).toBe(8);
        expect(result?.deltaRank).toBe(40_000);
        expect(result?.newEstimatedRank).toBe(
          rankForPoints(CAPTAIN_SWAP_LIVE_POINTS + 8)?.liveRank
        );
      });
    }
  );

  Scenario(
    'The flat model prices the change when the curve has nothing to say',
    ({ Given, And, When, Then }) => {
      let setup: ReturnType<typeof captainSwapSetup>;
      let result: WhatIfResult | null = null;

      Given('Salah is captain on 4 points and Haaland is in the XI on 12 points', () => {
        setup = captainSwapSetup();
      });
      And('the live-rank estimator returns no estimate', () => {
        // Nothing to set up: the estimator below always returns null.
      });
      When('I simulate a captain swap from Salah to Haaland with that estimator', () => {
        result = simulateWhatIf({
          ...setup,
          swap: { type: 'captain', from: 1, to: 2 },
          preGwRank: PRE_GW_RANK,
          avgEntryScore: AVG_ENTRY_SCORE,
          currentLivePoints: CAPTAIN_SWAP_LIVE_POINTS,
          rankForPoints: () => null,
        });
      });
      Then('the estimated rank improves by the flat 5600 places', () => {
        expect(result?.deltaRank).toBe(8 * 700);
      });
    }
  );
});
