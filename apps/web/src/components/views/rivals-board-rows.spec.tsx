import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { renderToString } from 'react-dom/server';
import { TamaguiProvider } from 'tamagui';
import { expect } from 'vitest';

import type { FplLeagueStanding } from '@simplyfpl/types';
import { RivalCell } from '@simplyfpl/ui';
import config from '@simplyfpl/ui/tamagui.config';

import { orderRivalRows } from './rivals-board-model';
import type { OrderedRivalRow, RivalsBoardRow } from './rivals-board-model';
import { rivalPicksState } from './rivals-board-section';

const feature = await loadFeature('./src/components/views/rivals-board-rows.feature');

const ME = 100;
const ABOVE = 200;
const BELOW = 300;

function makeStanding(entry: number, playerName: string, rank: number): FplLeagueStanding {
  return {
    id: entry,
    entry,
    entry_name: `${playerName} XI`,
    player_name: playerName,
    rank,
    last_rank: rank,
    rank_sort: rank,
    total: 1000 - rank,
    event_total: 40,
  };
}

function makeBoardRow(entryId: number, livePoints: number): RivalsBoardRow {
  return {
    entryId,
    entryName: `${entryId} XI`,
    playerName: String(entryId),
    livePoints,
    captainElement: null,
    captainMultiplier: 2,
    activeChip: null,
    transferHits: 0,
    benchPointsWasted: 0,
  };
}

function leagueStandings(): Map<number, FplLeagueStanding> {
  return new Map([
    [ABOVE, makeStanding(ABOVE, 'Above', 2)],
    [ME, makeStanding(ME, 'Me', 3)],
    [BELOW, makeStanding(BELOW, 'Below', 4)],
  ]);
}

function visibleText(markup: string): string {
  return markup
    .replace(/<style[^>]*>[\s\S]*?<\/style>/g, '')
    .replace(/<!--.*?-->/g, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function renderRivalRow(hasPicksError: boolean): string {
  return visibleText(
    renderToString(
      <TamaguiProvider config={config} defaultTheme="stadium">
        <RivalCell
          rank={4}
          managerName="Below"
          teamName="Below XI"
          livePoints={37}
          captainMultiplier={1}
          activeChip={null}
          transferHits={0}
          benchPointsWasted={0}
          picksState={rivalPicksState(undefined, hasPicksError)}
        />
      </TamaguiProvider>
    )
  );
}

describeFeature(feature, ({ Scenario }) => {
  Scenario('Live data arrives with only my picks loaded', ({ Given, And, When, Then }) => {
    let standings = new Map<number, FplLeagueStanding>();
    let board: RivalsBoardRow[] = [];
    let rows: OrderedRivalRow[] = [];

    Given('a league where I am 3rd and two rivals are 2nd and 4th', () => {
      standings = leagueStandings();
    });

    And('only my picks have loaded', () => {
      board = [makeBoardRow(ME, 55)];
    });

    When('the board is ordered with live data', () => {
      rows = orderRivalRows({
        board,
        includedEntryIds: [ME, ABOVE, BELOW],
        standingsByEntry: standings,
      });
    });

    Then('the board lists 3 rows', () => {
      expect(rows).toHaveLength(3);
    });

    And('my row comes first, then the rivals in standings order', () => {
      expect(rows.map((r) => r.entryId)).toEqual([ME, ABOVE, BELOW]);
      expect(rows.map((r) => r.row === undefined)).toEqual([false, true, true]);
    });
  });

  Scenario(
    'Rivals with live points come first, ordered by points',
    ({ Given, And, When, Then }) => {
      let standings = new Map<number, FplLeagueStanding>();
      let board: RivalsBoardRow[] = [];
      let rows: OrderedRivalRow[] = [];

      Given('a league where I am 3rd and two rivals are 2nd and 4th', () => {
        standings = leagueStandings();
      });

      And("my picks and the 4th-placed rival's picks have loaded", () => {
        board = [makeBoardRow(ME, 55)];
      });

      And('the 4th-placed rival has more live points than me', () => {
        board = [makeBoardRow(BELOW, 70), ...board];
      });

      When('the board is ordered with live data', () => {
        rows = orderRivalRows({
          board,
          includedEntryIds: [ME, ABOVE, BELOW],
          standingsByEntry: standings,
        });
      });

      Then('the rows are the 4th-placed rival, me, then the 2nd-placed rival', () => {
        expect(rows.map((r) => r.entryId)).toEqual([BELOW, ME, ABOVE]);
      });
    }
  );

  Scenario('A rival whose picks failed says so', ({ Given, When, Then, And }) => {
    let hasPicksError = false;
    let text = '';

    Given('a rival row whose picks failed to load', () => {
      hasPicksError = true;
    });

    When('the rival row renders', () => {
      text = renderRivalRow(hasPicksError);
    });

    Then('it shows "Picks unavailable"', () => {
      expect(text).toContain('Picks unavailable');
    });

    And('it shows no live points', () => {
      expect(text).toContain('—');
      expect(text).not.toContain('37');
    });
  });

  Scenario(
    'A rival whose picks are still loading shows no figures',
    ({ Given, When, Then, And }) => {
      let hasPicksError = true;
      let text = '';

      Given('a rival row whose picks are still loading', () => {
        hasPicksError = false;
      });

      When('the rival row renders', () => {
        text = renderRivalRow(hasPicksError);
      });

      Then('it shows no live points', () => {
        expect(text).toContain('—');
        expect(text).not.toContain('37');
      });

      And('it does not show "Picks unavailable"', () => {
        expect(text).not.toContain('Picks unavailable');
      });
    }
  );
});
