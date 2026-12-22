import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import { calculateLivePoints, simulateWhatIf } from '@simplyfpl/fpl-client';
import type { BonusPrediction, RankForPoints, WhatIfResult } from '@simplyfpl/fpl-client';
import type { FplEntryPick, FplLiveElement } from '@simplyfpl/types';

import { derivePoints, displayedSquadFor } from './live-rank-derive';
import { benchPlayers, deriveFormation, rowsForFormation } from './live-rank-squad';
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

function squadWithBlankCaptain() {
  const ready = readyWith(0, 4);
  const types = [3, 4, 1, 2, 2, 2, 2, 3, 3, 3, 4, 1, 2, 3, 4];
  ready.bootstrap.elements = types.map((elementType, index) => ({
    id: index + 1,
    web_name: 'P' + String(index + 1),
    first_name: 'Player',
    second_name: String(index + 1),
    team: 1,
    element_type: elementType,
    now_cost: 50,
    total_points: 0,
    event_points: 0,
    selected_by_percent: '0',
    transfers_in_event: 0,
    transfers_out_event: 0,
    chance_of_playing_next_round: null,
    news: '',
  }));
  ready.picks.picks = ready.bootstrap.elements.map(({ id }) => {
    const multiplier = id > 11 ? 0 : 1;
    return { ...pick(id, id, id === CAPTAIN ? 2 : multiplier), is_vice_captain: id === STARTER };
  });
  ready.liveGw.elements = ready.bootstrap.elements.map(({ id }) => {
    const live = liveEl(id, id === 13 ? 8 : 4);
    if (id === CAPTAIN) return { ...live, stats: { ...live.stats, minutes: 0, total_points: 0 } };
    return live;
  });
  return ready;
}

describeFeature(feature, (f) => {
  f.Scenario(
    'Post-subs uses the projected eleven for the pitch and simulator',
    ({ Given, When, Then, And }) => {
      let ready: LiveRankReady;
      let displayed: LiveRankReady;
      let points: ReturnType<typeof derivePoints>;
      Given('my captain did not play and my first outfield substitute scored eight', () => {
        ready = squadWithBlankCaptain();
      });
      When('I view the Touchline post-subs score', () => {
        points = derivePoints({
          ready,
          fixtures: [],
          bootstrap: ready.bootstrap,
          currentGw: 7,
          subsMode: 'post',
        });
        const squad = displayedSquadFor(ready, points);
        if (!squad) throw new Error('Expected the projected squad');
        displayed = squad;
      });
      Then(
        'the substitute starts, the vice takes the armband and the captain joins the bench',
        () => {
          const starters = rowsForFormation(displayed, points.bonusMap, ready.picks).flat();
          expect(starters).toHaveLength(11);
          expect(starters.find((p) => p.isCaptain)).toMatchObject({ key: STARTER, badge: '8' });
          expect(starters.find((p) => p.isSub)).toMatchObject({ key: 13, badge: '8' });
          expect(deriveFormation(displayed.picks, displayed.bootstrap)).toBe('5–3–2');
          expect(benchPlayers(displayed).map((p) => p.key)).toEqual([12, CAPTAIN, 14, 15]);
          expect(points.displayedPoints).toBe(52);
        }
      );
      And('trying that substitute as captain adds four and leaves the saved squad intact', () => {
        const result = simulateWhatIf({
          currentLivePoints: points.displayedPoints,
          bonusMap: points.bonusMap,
          avgEntryScore: points.avgEntryScore,
          preGwRank: points.preGwRank,
          picks: displayed.picks,
          liveGw: displayed.liveGw,
          swap: { type: 'captain', from: STARTER, to: 13 },
        });
        expect(result?.deltaPoints).toBe(4);
        expect(ready).toEqual(squadWithBlankCaptain());
        expect(displayedSquadFor(ready, { ...points, shouldShowPostSubs: false })).toBe(ready);
      });
    }
  );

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
