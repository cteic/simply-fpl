import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type { LiveRankEstimate } from '@simplyfpl/fpl-client';
import type { FplEntryPick, FplFixture, FplLiveElement, FplPlayer } from '@simplyfpl/types';

import { computeLiveRankEstimate, computePostSubsRankEstimate } from './use-live-rank-estimate';
import type { LiveRankEstimateInput } from './use-live-rank-estimate';

const feature = await loadFeature('./src/live-rank/post-subs-estimate.feature');

const GW = 7;
// Team 1 has played; team 2 plays later. Element 6 is a team 2 midfielder.
const LATE_TEAM = 2;
const BLANK_STARTER = 6;
const BENCH_MID = 14;

// 1 GK, 4 DEF, 4 MID, 2 FWD, then a bench of GK, DEF, MID, FWD.
const ELEMENT_TYPES = [1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 1, 2, 3, 4];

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

function liveEl(id: number, minutes: number, totalPoints: number): FplLiveElement {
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
      total_points: totalPoints,
      clearances_blocks_interceptions: 0,
      tackles: 0,
    },
    explain: [],
  };
}

function pick(element: number): FplEntryPick {
  const position = element;
  return {
    element,
    position,
    multiplier: position > 11 ? 0 : 1,
    is_captain: false,
    is_vice_captain: false,
  };
}

type MatchState = 'upcoming' | 'in-play' | 'finished';

function fixture(id: number, [teamH, teamA]: [number, number], state: MatchState): FplFixture {
  const isFinished = state === 'finished';
  return {
    id,
    event: GW,
    started: state !== 'upcoming',
    finished: isFinished,
    finished_provisional: isFinished,
    kickoff_time: isFinished ? '2026-01-01T12:00:00Z' : '2026-01-01T17:30:00Z',
    team_h: teamH,
    team_a: teamA,
    team_h_score: isFinished ? 1 : null,
    team_a_score: isFinished ? 0 : null,
    team_h_difficulty: 3,
    team_a_difficulty: 3,
  };
}

function buildInput(lateMatch: MatchState): LiveRankEstimateInput {
  const ids = Array.from({ length: 15 }, (_, i) => i + 1);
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
      picks: ids.map(pick),
    },
    bootstrap: {
      elements: ids.map(player),
      teams: [],
      events: [
        {
          id: GW,
          name: `Gameweek ${GW}`,
          deadline_time: '2026-01-01T00:00:00Z',
          is_current: true,
          is_next: false,
          is_previous: false,
          average_entry_score: 50,
          highest_score: null,
          finished: false,
        },
      ],
      element_types: [],
    },
    liveGw: {
      elements: ids.map((id) => {
        if (id === BLANK_STARTER) return liveEl(id, 0, 0);
        if (id === BENCH_MID) return liveEl(id, 90, 8);
        return liveEl(id, 90, 4);
      }),
    },
    fixtures: [fixture(1, [1, 3], 'finished'), fixture(2, [LATE_TEAM, 4], lateMatch)],
    gw: GW,
  };
}

describeFeature(feature, (f) => {
  f.Scenario(
    'A starter whose match has not kicked off keeps his place',
    ({ Given, And, When, Then }) => {
      let input: LiveRankEstimateInput;
      let live: LiveRankEstimate | null = null;
      let postSubs: LiveRankEstimate | null = null;

      Given('a starting midfielder on 0 minutes whose match has not kicked off', () => {
        input = buildInput('upcoming');
      });
      And('a bench midfielder who has played and scored 8 points', () => {
        expect(input.liveGw.elements.find((e) => e.id === BENCH_MID)?.stats.total_points).toBe(8);
      });
      When('the live and post-subs ranks are estimated', () => {
        live = computeLiveRankEstimate(input);
        postSubs = computePostSubsRankEstimate(input);
      });
      Then('the post-subs rank equals the live rank', () => {
        expect(live).not.toBeNull();
        expect(postSubs?.liveRank).toBe(live?.liveRank);
      });
    }
  );

  f.Scenario(
    'A starter whose match is over with no minutes is substituted',
    ({ Given, And, When, Then }) => {
      let input: LiveRankEstimateInput;
      let live: LiveRankEstimate | null = null;
      let postSubs: LiveRankEstimate | null = null;

      Given('a starting midfielder on 0 minutes whose match has finished', () => {
        input = buildInput('finished');
      });
      And('a bench midfielder who has played and scored 8 points', () => {
        expect(input.liveGw.elements.find((e) => e.id === BENCH_MID)?.stats.total_points).toBe(8);
      });
      When('the live and post-subs ranks are estimated', () => {
        live = computeLiveRankEstimate(input);
        postSubs = computePostSubsRankEstimate(input);
      });
      Then('the post-subs rank is better than the live rank', () => {
        expect(postSubs?.liveRank ?? 0).toBeLessThan(live?.liveRank ?? 0);
      });
    }
  );

  f.Scenario(
    'A starter on 0 minutes whose match is in progress is substituted',
    ({ Given, And, When, Then }) => {
      let input: LiveRankEstimateInput;
      let live: LiveRankEstimate | null = null;
      let postSubs: LiveRankEstimate | null = null;

      Given('a starting midfielder on 0 minutes whose match is in progress', () => {
        input = buildInput('in-play');
      });
      And('a bench midfielder who has played and scored 8 points', () => {
        expect(input.liveGw.elements.find((e) => e.id === BENCH_MID)?.stats.total_points).toBe(8);
      });
      When('the live and post-subs ranks are estimated', () => {
        live = computeLiveRankEstimate(input);
        postSubs = computePostSubsRankEstimate(input);
      });
      Then('the post-subs rank is better than the live rank', () => {
        expect(postSubs?.liveRank ?? 0).toBeLessThan(live?.liveRank ?? 0);
      });
    }
  );
});
