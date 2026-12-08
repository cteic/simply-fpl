/**
 * Shared feature: ../../packages/features/src/rivals/rivals.feature
 * This spec and packages/features/src/rivals/rivals.spec.ts consume the same
 * Gherkin scenarios. Only the import paths differ — mobile imports from the
 * feature package root; web imports them as co-located package internals.
 * See apps/mobile/README.md for the shared-feature convention.
 */
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import {
  computeDifferentials,
  computeRivalsBoard,
  selectRivalEntryIds,
  type Differentials,
  type RivalRow,
  type SelectRivalsResult,
} from '@simplyfpl/features/rivals';
import type {
  FplBootstrapStatic,
  FplEntryGameweekPicks,
  FplEntryPick,
  FplLeagueStanding,
  FplLiveGameweek,
} from '@simplyfpl/types';

const feature = await loadFeature('../../packages/features/src/rivals/rivals.feature');

const BOOTSTRAP: FplBootstrapStatic = { elements: [], teams: [], events: [], element_types: [] };
const NO_STANDINGS: FplLeagueStanding[] = [];

function makeStanding(entry: number, rank: number): FplLeagueStanding {
  return {
    id: entry,
    entry,
    entry_name: `Team ${entry}`,
    player_name: `Player ${entry}`,
    rank,
    last_rank: rank,
    rank_sort: rank,
    total: 1000 - rank,
    event_total: 60 - rank,
  };
}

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
    elements: Object.entries(scores).map(([id, points]) => ({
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
        total_points: points,
        clearances_blocks_interceptions: 0,
        tackles: 0,
      },
      explain: [],
    })),
  };
}

function makeXi(startElement: number, captainEl: number): FplEntryPick[] {
  return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((pos) => {
    const el = startElement + pos - 1;
    const isCap = el === captainEl;
    return isCap ? makeCaptain(el, pos, 2) : makePick(el, pos, 1);
  });
}

describeFeature(feature, ({ Scenario }) => {
  Scenario('Rivals board shows live rank with correct ordering', ({ Given, When, Then }) => {
    let result: RivalRow[];

    Given('two rivals where rival A scores 60 and rival B scores 45 live', () => {});

    When('I compute the rivals board', () => {
      const scoresA: Record<number, number> = {};
      const scoresB: Record<number, number> = {};
      for (let i = 0; i < 11; i++) {
        scoresA[1 + i] = i === 0 ? 20 : 4;
        scoresB[100 + i] = i === 0 ? 5 : 4;
      }
      const liveData = makeLive({ ...scoresA, ...scoresB });
      result = computeRivalsBoard({
        userEntryId: 0,
        leagueStandings: NO_STANDINGS,
        rivalsData: [
          {
            entryId: 1,
            entryName: 'Alpha FC',
            playerName: 'Alice',
            picks: makePicks(null, 0, makeXi(1, 1)),
          },
          {
            entryId: 2,
            entryName: 'Beta FC',
            playerName: 'Bob',
            picks: makePicks(null, 0, makeXi(100, 100)),
          },
        ],
        liveGw: liveData,
        bootstrap: BOOTSTRAP,
      });
    });

    Then('rival A should appear first with rank 1', () => {
      expect(result[0]?.entryId).toBe(1);
    });
  });

  Scenario('Differentials show players unique to each manager', ({ Given, When, Then, And }) => {
    let result: Differentials;
    const myPicks = makePicks(null, 0, [
      makeCaptain(10, 1, 2),
      ...[2, 3, 4, 5, 6, 7, 8, 9, 11, 12].map((n, i) => makePick(n, i + 2, 1)),
    ]);
    const theirPicks = makePicks(null, 0, [
      makeCaptain(20, 1, 2),
      ...[2, 3, 4, 5, 6, 7, 8, 9, 11, 12].map((n, i) => makePick(n, i + 2, 1)),
    ]);

    Given('my squad has player 10 but the rival does not', () => {});
    And('the rival squad has player 20 but I do not', () => {});

    When('I compute the differentials', () => {
      result = computeDifferentials(myPicks, theirPicks);
    });

    Then('player 10 should be in my unique picks', () => {
      expect(result.yoursOnly).toContain(10);
    });

    And('player 20 should be in the rival unique picks', () => {
      expect(result.theirsOnly).toContain(20);
    });
  });

  Scenario(
    'Differentials report same captaincy when both managers captain the same player',
    ({ Given, When, Then }) => {
      let result: Differentials;

      Given('both managers captain player 5', () => {});

      When('I compute the differentials', () => {
        const picks = (captainEl: number) =>
          makePicks(null, 0, [
            makeCaptain(captainEl, 1, 2),
            ...[1, 2, 3, 4, 6, 7, 8, 9, 10, 11].map((n, i) => makePick(n, i + 2, 1)),
          ]);
        result = computeDifferentials(picks(5), picks(5));
      });

      Then('the captaincy diff same flag should be true', () => {
        expect(result.captaincyDiff.same).toBe(true);
        expect(result.captaincyDiff.yours).toBe(5);
      });
    }
  );

  Scenario(
    'Mid-size league with fewer than 20 members shows all members as rivals',
    ({ Given, When, Then, And }) => {
      let standings: FplLeagueStanding[] = [];
      let result: SelectRivalsResult;

      Given('a league with 12 entries and I sit at rank 7', () => {
        standings = Array.from({ length: 12 }, (_, i) => makeStanding(200 + i, i + 1));
      });

      When('I select rivals', () => {
        result = selectRivalEntryIds(standings, 206);
      });

      Then('all 11 other entries should be rivals', () => {
        expect(result.rivalEntryIds).toHaveLength(11);
      });

      And('the whole-league flag should be true', () => {
        expect(result.isWholeLeague).toBe(true);
      });
    }
  );

  Scenario('Small league renders every other manager as a rival', ({ Given, When, Then, And }) => {
    let standings: FplLeagueStanding[] = [];
    let result: SelectRivalsResult;

    Given('a league with 6 entries and I sit at rank 3', () => {
      standings = [1, 2, 3, 4, 5, 6].map((entry) => makeStanding(entry, entry));
    });

    When('I select rivals', () => {
      result = selectRivalEntryIds(standings, 3);
    });

    Then('every other entry should be a rival', () => {
      expect(result.rivalEntryIds.sort((a, b) => a - b)).toEqual([1, 2, 4, 5, 6]);
    });

    And('the whole-league flag should be true', () => {
      expect(result.isWholeLeague).toBe(true);
    });
  });

  Scenario('Standard league shows two managers above and two below', ({ Given, When, Then }) => {
    let standings: FplLeagueStanding[] = [];
    let result: SelectRivalsResult;

    Given('a league with 20 entries and I sit at rank 10', () => {
      standings = Array.from({ length: 20 }, (_, i) => makeStanding(100 + i, i + 1));
    });

    When('I select rivals', () => {
      result = selectRivalEntryIds(standings, 109);
    });

    Then('I should see the four managers in ranks 8, 9, 11 and 12', () => {
      expect(result.rivalEntryIds).toEqual([107, 108, 110, 111]);
      expect(result.isWholeLeague).toBe(false);
    });
  });
});
