import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import { calculateLivePoints, simulateWhatIf } from '@simplyfpl/fpl-client';
import type { BonusPrediction, RankForPoints, WhatIfResult } from '@simplyfpl/fpl-client';
import type { FplEntryPick, FplLiveElement } from '@simplyfpl/types';

import type { LiveRankReady } from './live-rank-types';
import { simulationInputFor } from './use-live-rank-what-if';

const feature = await loadFeature('./use-live-rank-what-if.feature');

const CAPTAIN = 1;
const STARTER = 2;

function pick(element: number, position: number, multiplier: number): FplEntryPick {
  return {
    element,
    position,
    multiplier,
    is_captain: element === CAPTAIN,
    is_vice_captain: false,
  };
}

function liveEl(id: number, totalPoints: number): FplLiveElement {
  return {
    id,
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
  };
}

function readyWith(captainPoints: number, starterPoints: number): LiveRankReady {
  return {
    entry: {
      id: 42,
      player_first_name: 'Test',
      player_last_name: 'Manager',
      name: 'Test FC',
      summary_overall_rank: 500_000,
      summary_overall_points: 0,
      summary_event_rank: null,
      summary_event_points: 0,
    },
    picks: {
      active_chip: null,
      automatic_subs: [],
      entry_history: {
        event: 7,
        points: 0,
        total_points: 0,
        rank: 0,
        rank_sort: 0,
        overall_rank: 0,
        event_transfers: 0,
        event_transfers_cost: 0,
        points_on_bench: 0,
      },
      picks: [pick(CAPTAIN, 1, 2), pick(STARTER, 2, 1)],
    },
    liveGw: { elements: [liveEl(CAPTAIN, captainPoints), liveEl(STARTER, starterPoints)] },
    bootstrap: { elements: [], teams: [], events: [], element_types: [] },
  };
}

describeFeature(feature, (f) => {
  f.Scenario(
    'A captain change is priced with the live estimator and the live bonus',
    ({ Given, And, When, Then }) => {
      let ready: LiveRankReady;
      let bonusMap = new Map<number, BonusPrediction>();
      let rankForPoints: RankForPoints;
      let result: WhatIfResult | null = null;

      Given('a live squad whose captain has 2 points', () => {
        ready = readyWith(2, 10);
      });
      And('a starter with 10 points and 3 provisional bonus', () => {
        bonusMap = new Map([[STARTER, { bonus: 3, provisional: true }]]);
      });
      And('a live-rank estimator worth 100 places a point', () => {
        rankForPoints = (points) => ({
          liveRank: 100_000 - points * 100,
          movement: 0,
          direction: 'flat',
          source: 'official-curve',
        });
      });
      When('What if? moves the armband to that starter', () => {
        const livePoints = calculateLivePoints(ready.picks, ready.liveGw, bonusMap);
        const input = simulationInputFor({
          ready,
          livePoints,
          avgEntryScore: 50,
          bonusMap,
          rankForPoints,
        });
        result = simulateWhatIf({
          picks: ready.picks,
          liveGw: ready.liveGw,
          swap: { type: 'captain', from: CAPTAIN, to: STARTER },
          preGwRank: input.preGwRank,
          avgEntryScore: input.avgEntryScore,
          currentLivePoints: input.currentLivePoints,
          bonusMap: input.bonusMap,
          ...(input.rankForPoints ? { rankForPoints: input.rankForPoints } : {}),
        });
      });
      Then('the simulated score counts the provisional bonus', () => {
        // Now 2x2 + 13 = 17. After the swap 2 + 2x13 = 28.
        expect(result?.newLivePoints).toBe(28);
        expect(result?.deltaPoints).toBe(11);
      });
      And('the rank change comes from the live-rank estimator, not 700 places a point', () => {
        expect(result?.deltaRank).toBe(1_100);
      });
    }
  );
});
