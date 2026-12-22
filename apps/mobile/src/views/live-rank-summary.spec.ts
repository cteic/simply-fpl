import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type { FplEntryPick, FplFixture, FplLiveElement, FplPlayer } from '@simplyfpl/types';

import { rowsForFormation } from './live-rank-pitch-data';
import { computePoints } from './live-rank-summary';
import type { ReadyInputs } from './live-rank-summary';

const feature = await loadFeature('./live-rank-summary.feature');

const GW = 7;
// Team 2 plays later than team 1. Element 6 is a team 2 midfielder.
const LATE_TEAM = 2;
const BLANK_STARTER = 6;
const FIRST_OUTFIELD_SUB = 13;
const BENCH_MID = 14;

// 1 GK, 4 DEF, 4 MID, 2 FWD, then a bench of GK, DEF, MID, FWD.
const ELEMENT_TYPES = [1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 1, 2, 3, 4];
const POINTS_BY_ID = new Map([
  [BLANK_STARTER, 0],
  [BENCH_MID, 8],
]);
const IDS = Array.from({ length: 15 }, (_, i) => i + 1);

function player(id: number): FplPlayer {
  return {
    id,
    web_name: `P${id}`,
    first_name: 'Test',
    second_name: `Player ${id}`,
    team: id === BLANK_STARTER ? LATE_TEAM : 1,
    element_type: ELEMENT_TYPES[id - 1] ?? 3,
    now_cost: 50,
    total_points: 0,
    event_points: 0,
    selected_by_percent: '0',
    transfers_in_event: 0,
    transfers_out_event: 0,
    chance_of_playing_next_round: null,
    news: '',
  };
}

function liveEl(id: number): FplLiveElement {
  const minutes = id === BLANK_STARTER ? 0 : 90;
  const points = POINTS_BY_ID.get(id) ?? 4;
  return {
    id,
    stats: {
      minutes,
      goals_scored: 0,
      assists: 0,
      clean_sheets: 0,
      goals_conceded: 0,
      yellow_cards: 0,
      red_cards: 0,
      saves: 0,
      bonus: 0,
      bps: 0,
      total_points: points,
      clearances_blocks_interceptions: 0,
      tackles: 0,
    },
    explain: [],
  };
}

function pick(element: number): FplEntryPick {
  return {
    element,
    position: element,
    multiplier: element > 11 ? 0 : 1,
    is_captain: false,
    is_vice_captain: false,
  };
}

function fixture(id: number, teams: [number, number], finished: boolean): FplFixture {
  return {
    id,
    event: GW,
    started: finished,
    finished,
    finished_provisional: finished,
    kickoff_time: finished ? '2026-01-01T12:00:00Z' : '2026-01-01T17:30:00Z',
    team_h: teams[0],
    team_a: teams[1],
    team_h_score: finished ? 1 : null,
    team_a_score: finished ? 0 : null,
    team_h_difficulty: 3,
    team_a_difficulty: 3,
  };
}

function readyInputs(): ReadyInputs {
  return {
    entry: {
      id: 42,
      player_first_name: 'Test',
      player_last_name: 'Manager',
      name: 'Test FC',
      summary_overall_rank: 124_356,
      summary_overall_points: 0,
      summary_event_rank: null,
      summary_event_points: 0,
    },
    picks: {
      active_chip: null,
      automatic_subs: [],
      entry_history: {
        event: GW,
        points: 0,
        total_points: 0,
        rank: 0,
        rank_sort: 0,
        overall_rank: 0,
        event_transfers: 0,
        event_transfers_cost: 0,
        points_on_bench: 0,
      },
      picks: IDS.map(pick),
    },
    liveGw: { elements: IDS.map(liveEl) },
    bootstrap: { elements: IDS.map(player), teams: [], events: [], element_types: [] },
  };
}

function fixturesFor(lateMatchFinished: boolean): FplFixture[] {
  return [fixture(1, [1, 3], true), fixture(2, [LATE_TEAM, 4], lateMatchFinished)];
}

describeFeature(feature, (f) => {
  let fixtures: FplFixture[] | undefined;
  let points: ReturnType<typeof computePoints>;

  f.Scenario(
    'A starter whose match has not kicked off keeps his place',
    ({ Given, And, When, Then }) => {
      Given('a starting midfielder on 0 minutes whose match has not kicked off', () => {
        fixtures = fixturesFor(false);
      });
      And('a bench midfielder who has played and scored 8 points', () => {
        expect(liveEl(BENCH_MID).stats.total_points).toBe(8);
      });
      When('the dashboard works out its points', () => {
        points = computePoints(readyInputs(), fixtures);
      });
      Then('the post-subs points equal the live points', () => {
        expect(points.postSubsPoints).toBe(points.livePoints);
      });
    }
  );

  f.Scenario(
    'A starter whose match is over with no minutes is substituted',
    ({ Given, And, When, Then }) => {
      Given('a starting midfielder on 0 minutes whose match has finished', () => {
        fixtures = fixturesFor(true);
      });
      And('a bench midfielder who has played and scored 8 points', () => {
        expect(liveEl(BENCH_MID).stats.total_points).toBe(8);
      });
      When('the dashboard works out its points', () => {
        points = computePoints(readyInputs(), fixtures);
      });
      Then('the post-subs points are higher than the live points', () => {
        expect(points.postSubsPoints).toBeGreaterThan(points.livePoints);
        const { projectedPicks, bonusMap } = points;
        if (!projectedPicks) throw new Error('Expected projected picks');
        const ready = readyInputs();
        const starters = rowsForFormation(
          { ...ready, picks: projectedPicks },
          bonusMap,
          ready.picks
        ).flat();
        expect(starters.some((player) => player.key === BLANK_STARTER)).toBe(false);
        // The 4–4–2 can become a 5–3–2. The first defender comes on before the higher-scoring midfielder.
        expect(starters.find((player) => player.key === FIRST_OUTFIELD_SUB)).toMatchObject({
          isSub: true,
          badge: '4',
        });
      });
    }
  );

  f.Scenario('Without fixtures nobody is substituted yet', ({ Given, And, When, Then }) => {
    Given('a starting midfielder on 0 minutes whose match has finished', () => {
      fixtures = fixturesFor(true);
    });
    And('the fixtures have not loaded', () => {
      fixtures = undefined;
    });
    When('the dashboard works out its points', () => {
      points = computePoints(readyInputs(), fixtures);
    });
    Then('the post-subs points equal the live points', () => {
      expect(points.postSubsPoints).toBe(points.livePoints);
    });
  });
});
