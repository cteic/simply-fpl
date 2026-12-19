import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type {
  FplBootstrapStatic,
  FplEntryGameweekPicks,
  FplEntryPick,
  FplFixture,
  FplLiveElement,
  FplLiveGameweek,
  FplPlayer,
} from '@simplyfpl/types';

import {
  buildGameweekState,
  projectMultipliers,
  projectPostSubsPicks,
} from './head-to-head-projection';

const feature = await loadFeature('./head-to-head-projection.feature');

const GW = 9;
// Team 1 has finished its match. Element 6 is a team 2 midfielder.
const EARLY_TEAM = 1;
const LATE_TEAM = 2;
const STARTER_MID = 6;
const VICE = 7;
// The bench defender ahead of him did not play, so the bench midfielder is first in line.
const BENCH_DEF_UNUSED = 13;
const BENCH_MID = 14;

// 1 GK, 4 DEF, 4 MID, 2 FWD, then a bench of GK, DEF, MID, FWD.
const ELEMENT_TYPES = [1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 1, 2, 3, 4];
const SQUAD = Array.from({ length: 15 }, (_, i) => i + 1);

type MatchState = 'upcoming' | 'in-play' | 'finished';

function player(id: number): FplPlayer {
  return {
    id,
    web_name: `P${id}`,
    first_name: 'Test',
    second_name: `Player ${id}`,
    team: id === STARTER_MID ? LATE_TEAM : EARLY_TEAM,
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

function liveEl(id: number, minutes: number): FplLiveElement {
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
      total_points: minutes > 0 ? 2 : 0,
      clearances_blocks_interceptions: 0,
      tackles: 0,
    },
    explain: [],
  };
}

function fixture(id: number, teams: [number, number], state: MatchState): FplFixture {
  const isOver = state === 'finished';
  return {
    id,
    event: GW,
    started: state !== 'upcoming',
    finished: isOver,
    finished_provisional: isOver,
    kickoff_time: `2026-01-0${id}T15:00:00Z`,
    team_h: teams[0],
    team_a: teams[1],
    team_h_score: state === 'upcoming' ? null : 0,
    team_a_score: state === 'upcoming' ? null : 0,
    team_h_difficulty: 3,
    team_a_difficulty: 3,
  };
}

function pick(element: number, captaincy: 'captain' | 'vice' | null): FplEntryPick {
  const baseMultiplier = element <= 11 ? 1 : 0;
  return {
    element,
    position: element,
    multiplier: captaincy === 'captain' ? 2 : baseMultiplier,
    is_captain: captaincy === 'captain',
    is_vice_captain: captaincy === 'vice',
  };
}

const bootstrap: FplBootstrapStatic = {
  elements: SQUAD.map(player),
  teams: [],
  events: [],
  element_types: [],
};

interface World {
  captain: number | null;
  fixtures: FplFixture[];
  live: FplLiveGameweek;
}

function picksFor(world: World): FplEntryGameweekPicks {
  return {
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
    picks: SQUAD.map((id) => {
      if (id === world.captain) return pick(id, 'captain');
      if (world.captain !== null && id === VICE) return pick(id, 'vice');
      return pick(id, null);
    }),
  };
}

function freshWorld(lateMatch: MatchState): World {
  return {
    captain: null,
    fixtures: [fixture(1, [EARLY_TEAM, 3], 'finished'), fixture(2, [LATE_TEAM, 4], lateMatch)],
    live: {
      elements: SQUAD.map((id) =>
        liveEl(id, id === STARTER_MID || id === BENCH_DEF_UNUSED ? 0 : 90)
      ),
    },
  };
}

function project(world: World): FplEntryGameweekPicks {
  return projectPostSubsPicks({
    picks: picksFor(world),
    liveGw: world.live,
    bootstrap,
    fixtures: world.fixtures,
  });
}

function positionOf(picks: FplEntryGameweekPicks, element: number): number {
  return picks.picks.find((p) => p.element === element)?.position ?? 0;
}

function multiplierOf(picks: FplEntryGameweekPicks, element: number): number {
  return picks.picks.find((p) => p.element === element)?.multiplier ?? -1;
}

describeFeature(feature, (f) => {
  f.Scenario(
    'A starter whose match has not kicked off keeps his place',
    ({ Given, And, When, Then }) => {
      let world = freshWorld('upcoming');
      let result: FplEntryGameweekPicks | null = null;

      Given('a starting midfielder on 0 minutes whose match has not kicked off', () => {
        world = freshWorld('upcoming');
      });
      And('a bench midfielder who has played 90 minutes', () => {
        expect(world.live.elements.find((e) => e.id === BENCH_MID)?.stats.minutes).toBe(90);
      });
      When('the post-subs picks are projected', () => {
        result = project(world);
      });
      Then('the starting midfielder stays in the starting XI', () => {
        if (!result) throw new Error('projection did not run');
        expect(positionOf(result, STARTER_MID)).toBe(STARTER_MID);
        expect(positionOf(result, BENCH_MID)).toBe(BENCH_MID);
      });
    }
  );

  f.Scenario(
    'A starter on 0 minutes whose match is in progress is substituted',
    ({ Given, And, When, Then }) => {
      let world = freshWorld('in-play');
      let result: FplEntryGameweekPicks | null = null;

      Given('a starting midfielder on 0 minutes whose match is in progress', () => {
        world = freshWorld('in-play');
      });
      And('a bench midfielder who has played 90 minutes', () => {
        expect(world.live.elements.find((e) => e.id === BENCH_MID)?.stats.minutes).toBe(90);
      });
      When('the post-subs picks are projected', () => {
        result = project(world);
      });
      Then('the bench midfielder replaces the starting midfielder', () => {
        if (!result) throw new Error('projection did not run');
        expect(positionOf(result, BENCH_MID)).toBe(STARTER_MID);
        expect(positionOf(result, STARTER_MID)).toBe(BENCH_MID);
        expect(multiplierOf(result, BENCH_MID)).toBe(1);
        expect(multiplierOf(result, STARTER_MID)).toBe(0);
      });
    }
  );

  f.Scenario(
    'A starter with a second match still to kick off keeps his place',
    ({ Given, And, When, Then }) => {
      let world = freshWorld('in-play');
      let result: FplEntryGameweekPicks | null = null;

      Given('a starting midfielder on 0 minutes whose first match is in progress', () => {
        world = freshWorld('in-play');
      });
      And('his second match this gameweek has not kicked off', () => {
        world.fixtures.push(fixture(3, [5, LATE_TEAM], 'upcoming'));
      });
      And('a bench midfielder who has played 90 minutes', () => {
        expect(world.live.elements.find((e) => e.id === BENCH_MID)?.stats.minutes).toBe(90);
      });
      When('the post-subs picks are projected', () => {
        result = project(world);
      });
      Then('the starting midfielder stays in the starting XI', () => {
        if (!result) throw new Error('projection did not run');
        expect(positionOf(result, STARTER_MID)).toBe(STARTER_MID);
      });
    }
  );

  f.Scenario(
    'A captain on 0 minutes whose match is in progress hands over the armband',
    ({ Given, And, When, Then }) => {
      let world = freshWorld('in-play');
      let result: FplEntryGameweekPicks | null = null;

      Given('a captain on 0 minutes whose match is in progress', () => {
        world = { ...freshWorld('in-play'), captain: STARTER_MID };
      });
      And('a vice-captain who has played 90 minutes', () => {
        expect(world.live.elements.find((e) => e.id === VICE)?.stats.minutes).toBe(90);
      });
      When('the post-subs picks are projected', () => {
        result = project(world);
      });
      Then('the vice-captain counts double', () => {
        if (!result) throw new Error('projection did not run');
        expect(multiplierOf(result, VICE)).toBe(2);
        expect(multiplierOf(result, BENCH_MID)).toBe(1);
      });
    }
  );

  f.Scenario(
    'The head-to-head projection substitutes the same in-play starter',
    ({ Given, And, When, Then }) => {
      let world = freshWorld('in-play');
      let multipliers = new Map<number, number>();

      Given('a starting midfielder on 0 minutes whose match is in progress', () => {
        world = freshWorld('in-play');
      });
      And('a bench midfielder who has played 90 minutes', () => {
        expect(world.live.elements.find((e) => e.id === BENCH_MID)?.stats.minutes).toBe(90);
      });
      When('the head-to-head multipliers are projected', () => {
        const state = buildGameweekState({
          bootstrap,
          liveGw: world.live,
          fixtures: world.fixtures,
          gameweek: GW,
        });
        multipliers = projectMultipliers(picksFor(world), bootstrap, state);
      });
      Then('the starting midfielder counts 0 times', () => {
        expect(multipliers.get(STARTER_MID)).toBe(0);
      });
      And('the bench midfielder counts once', () => {
        expect(multipliers.get(BENCH_MID)).toBe(1);
      });
    }
  );
});
