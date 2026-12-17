import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type {
  FplBootstrapStatic,
  FplEntryGameweekPicks,
  FplEntryPick,
  FplFixture,
} from '@simplyfpl/types';

import {
  computePlannerGrid,
  plannerGameweekSpan,
  type PlannerGameweekSpan,
  type PlannerGridCell,
} from './compute-planner-grid';

const feature = await loadFeature('./compute-planner-grid.feature');

function makePick(element: number, position: number): FplEntryPick {
  return { element, position, multiplier: 1, is_captain: false, is_vice_captain: false };
}

function makePicks(elements: number[]): FplEntryGameweekPicks {
  return {
    active_chip: null,
    automatic_subs: [],
    entry_history: {
      event: 1,
      points: 0,
      total_points: 0,
      rank: 1,
      rank_sort: 1,
      overall_rank: 1,
      event_transfers: 0,
      event_transfers_cost: 0,
      points_on_bench: 0,
    },
    picks: elements.map((el, idx) => makePick(el, idx + 1)),
  };
}

function makeBootstrap(gwId: number, isCurrent: boolean, playerIds: number[]): FplBootstrapStatic {
  return {
    elements: playerIds.map((id) => ({
      id,
      web_name: `Player${id}`,
      first_name: `F${id}`,
      second_name: `L${id}`,
      team: 1,
      element_type: 3,
      now_cost: 80,
      total_points: 50,
      event_points: 5,
      selected_by_percent: '5.0',
      transfers_in_event: 0,
      transfers_out_event: 0,
      chance_of_playing_next_round: null,
      news: '',
    })),
    teams: [{ id: 1, name: 'Arsenal', short_name: 'ARS', code: 3 }],
    events: [
      {
        id: gwId,
        name: `Gameweek ${gwId}`,
        deadline_time: '2025-08-15T17:30:00Z',
        is_current: isCurrent,
        is_next: false,
        is_previous: false,
        average_entry_score: 50,
        highest_score: null,
        finished: false,
      },
    ],
    element_types: [
      {
        id: 3,
        plural_name: 'Midfielders',
        plural_name_short: 'MID',
        singular_name: 'Midfielder',
        singular_name_short: 'MID',
      },
    ],
  };
}

interface FixtureSpec {
  event: number;
  teamH: number;
  teamA: number;
  id: number;
}

function makeFixture({ event, teamH, teamA, id }: FixtureSpec): FplFixture {
  return {
    id,
    event,
    finished: false,
    kickoff_time: '2025-08-15T19:00:00Z',
    team_h: teamH,
    team_a: teamA,
    team_h_score: null,
    team_a_score: null,
    team_h_difficulty: 3,
    team_a_difficulty: 3,
  };
}

describeFeature(feature, ({ Scenario }) => {
  Scenario('Grid returns the requested number of gameweeks', ({ Given, When, Then }) => {
    let result: PlannerGridCell[];

    Given('a squad of 11 starters and fixtures for 5 gameweeks from GW1', () => {});

    When('I compute the planner grid starting at GW1 with count 5', () => {
      const playerIds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
      const fixtures = [1, 2, 3, 4, 5].map((gw) =>
        makeFixture({ event: gw, teamH: 1, teamA: 2, id: gw })
      );
      result = computePlannerGrid({
        picks: makePicks(playerIds),
        bootstrap: makeBootstrap(1, false, playerIds),
        fixtures,
        startGameweek: 1,
        count: 5,
      });
    });

    Then('the grid should contain exactly 5 cells', () => {
      expect(result).toHaveLength(5);
    });
  });

  Scenario('Double gameweek cell is labelled correctly', ({ Given, When, Then }) => {
    let result: PlannerGridCell[];

    Given('a starter who has two fixtures in GW1', () => {});

    When('I compute the planner grid starting at GW1 with count 1', () => {
      const playerIds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
      const fixtures = [
        makeFixture({ event: 1, teamH: 1, teamA: 2, id: 1 }),
        makeFixture({ event: 1, teamH: 3, teamA: 1, id: 2 }),
      ];
      result = computePlannerGrid({
        picks: makePicks(playerIds),
        bootstrap: makeBootstrap(1, false, playerIds),
        fixtures,
        startGameweek: 1,
        count: 1,
      });
    });

    Then('the GW1 cell should be marked as a double gameweek', () => {
      expect(result[0]?.label).toMatch(/DGW/);
    });
  });

  Scenario('Blank gameweek cell is labelled correctly', ({ Given, When, Then }) => {
    let result: PlannerGridCell[];

    Given('a starter who has no fixture in GW1', () => {});

    When('I compute the planner grid starting at GW1 with count 1', () => {
      const playerIds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
      result = computePlannerGrid({
        picks: makePicks(playerIds),
        bootstrap: makeBootstrap(1, false, playerIds),
        fixtures: [],
        startGameweek: 1,
        count: 1,
      });
    });

    Then('the GW1 cell should be marked as a blank', () => {
      expect(result[0]?.label).toMatch(/Blank/);
    });
  });

  Scenario('Live gameweek label includes the Live indicator', ({ Given, When, Then }) => {
    let result: PlannerGridCell[];

    Given('bootstrap data marking GW2 as current and active', () => {});

    When('I compute the planner grid starting at GW2 with count 1', () => {
      const playerIds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
      result = computePlannerGrid({
        picks: makePicks(playerIds),
        bootstrap: makeBootstrap(2, true, playerIds),
        fixtures: [makeFixture({ event: 2, teamH: 1, teamA: 2, id: 1 })],
        startGameweek: 2,
        count: 1,
      });
    });

    Then('the GW2 cell label should include Live', () => {
      expect(result[0]?.label).toMatch(/Live/);
    });
  });

  Scenario(
    'Bench players at positions 12-15 are excluded from the planner grid',
    ({ Given, When, Then }) => {
      let result: PlannerGridCell[];

      Given('a squad of 15 players where positions 12-15 are bench players', () => {});

      When('I compute the planner grid starting at GW1 with count 1', () => {
        const allPlayerIds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
        const picks = makePicks(allPlayerIds);
        result = computePlannerGrid({
          picks,
          bootstrap: makeBootstrap(1, false, allPlayerIds),
          fixtures: [makeFixture({ event: 1, teamH: 1, teamA: 2, id: 1 })],
          startGameweek: 1,
          count: 1,
        });
      });

      Then('the grid cell should contain exactly 11 players', () => {
        expect(result[0]?.players).toHaveLength(11);
      });
    }
  );

  Scenario('The dot shows availability and nothing else', ({ Given, And, When, Then }) => {
    let result: PlannerGridCell[];
    const bootstrap = makeBootstrap(1, false, [1, 2, 3]);

    function setPlayer(id: number, eventPoints: number, chance: number | null): void {
      const player = bootstrap.elements.find((el) => el.id === id);
      if (!player) throw new Error(`no player ${id}`);
      player.event_points = eventPoints;
      player.chance_of_playing_next_round = chance;
    }

    function flagFor(id: number): string | undefined {
      return result[0]?.players.find((p) => p.playerId === id)?.form;
    }

    Given('a fit starter who scored 12 points last gameweek', () => {
      setPlayer(1, 12, null);
    });

    And('a starter rated 75% to play', () => {
      setPlayer(2, 12, 75);
    });

    And('a starter ruled out', () => {
      setPlayer(3, 0, 0);
    });

    When('I compute the planner grid starting at GW1 with count 1', () => {
      result = computePlannerGrid({
        picks: makePicks([1, 2, 3]),
        bootstrap,
        fixtures: [makeFixture({ event: 1, teamH: 1, teamA: 2, id: 1 })],
        startGameweek: 1,
        count: 1,
      });
    });

    Then('the fit starter should have no flag', () => {
      expect(flagFor(1)).toBe('none');
    });

    And('the doubtful starter should be flagged as a doubt', () => {
      expect(flagFor(2)).toBe('warning');
    });

    And('the ruled out starter should be flagged as out', () => {
      expect(flagFor(3)).toBe('bad');
    });
  });

  Scenario('The grid stops at the last gameweek of the season', ({ Given, When, Then }) => {
    let result: PlannerGridCell[];

    Given('a squad of 11 starters planning from GW37', () => {});

    When('I compute the planner grid starting at GW37 with count 5', () => {
      const playerIds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
      result = computePlannerGrid({
        picks: makePicks(playerIds),
        bootstrap: makeBootstrap(37, true, playerIds),
        fixtures: [37, 38].map((gw) => makeFixture({ event: gw, teamH: 1, teamA: 2, id: gw })),
        startGameweek: 37,
        count: 5,
      });
    });

    Then('the grid should show only GW37 and GW38', () => {
      expect(result.map((cell) => cell.gameweek)).toEqual([37, 38]);
    });
  });

  Scenario('The header span stops at GW38', ({ Given, When, Then }) => {
    let start = 0;
    let span: PlannerGameweekSpan;

    Given('the planner starts at GW38', () => {
      start = 38;
    });

    When('the gameweek span for 5 weeks is worked out', () => {
      span = plannerGameweekSpan(start, 5);
    });

    Then('the span runs from GW38 to GW38', () => {
      expect(span).toEqual({ first: 38, last: 38, count: 1 });
    });
  });
});
