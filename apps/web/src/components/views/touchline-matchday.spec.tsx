import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { renderToStaticMarkup } from 'react-dom/server';
import { TamaguiProvider } from 'tamagui';
import { describe, expect, it } from 'vitest';

import { LocaleProvider } from '@simplyfpl/i18n';
import type { FplLeagueStanding } from '@simplyfpl/types';
import config from '@simplyfpl/ui/tamagui.config';

import { TouchlineFrankPage } from './touchline-frank-page';
import { chunkRows, touchlineLeagueRows } from './touchline-league';
import { TouchlineMatchNote, TouchlineScore } from './touchline-score';

const feature = await loadFeature('./src/components/views/touchline-matchday.feature');

function standing(entry: number, rank: number, total: number): FplLeagueStanding {
  return {
    id: entry,
    entry,
    entry_name: 'XI ' + String(entry),
    player_name: String(entry),
    rank_sort: rank,
    rank,
    last_rank: entry,
    total,
    event_total: 0,
  };
}

describeFeature(feature, ({ Scenario }) => {
  Scenario('The saved team moves above a rival', ({ Given, When, Then, And }) => {
    let standings: FplLeagueStanding[] = [];
    let table: ReturnType<typeof touchlineLeagueRows>;
    Given('my team is second with 1096 points', () => {
      standings = [standing(1, 1, 1099), standing(3, 2, 1096), standing(2, 3, 1094)];
    });
    When('I view the Touchline table', () => {
      table = touchlineLeagueRows(standings, 3);
    });
    Then('the leading rival is 3 points ahead and the trailing rival is 2 behind', () => {
      expect(table.rows.map((row) => row.gap)).toEqual([3, 0, -2]);
      expect(table.rows.map((row) => row.movement)).toEqual([0, 1, -1]);
      expect(table.rows.map((row) => row.isMe)).toEqual([false, true, false]);
    });
    And('the comparison opens against the manager directly above me', () => {
      expect(table.rival?.entry).toBe(1);
    });
  });
  Scenario('The current team is absent from the returned standings', ({ Given, When, Then }) => {
    let standings: FplLeagueStanding[] = [];
    let table: ReturnType<typeof touchlineLeagueRows>;
    Given('a page of standings without my team', () => {
      standings = [standing(1, 1, 1099)];
    });
    When('I view the Touchline table', () => {
      table = touchlineLeagueRows(standings, 3);
    });
    Then('no gaps or nearby comparison are invented', () => {
      expect(table.rival).toBeUndefined();
      expect(table.rows[0]?.gap).toBeUndefined();
      expect(table.rows[0]?.gw).toBe(0);
    });
  });
});

it('keeps a level rival in the comparison and leaves a sole manager without an opponent', () => {
  const me = standing(1, 1, 1099);
  const rival = { ...standing(2, 2, 1099), entry_name: '', player_name: 'Ali' };
  const tied = touchlineLeagueRows([me, rival], 1);
  expect(tied.rival).toBe(rival);
  expect(tied.rows[1]).toMatchObject({ team: 'Ali', gap: 0, isMe: false });
  expect(touchlineLeagueRows([me], 1).rival).toBeUndefined();
});

it('splits league rows into chunks and never loops on a size below one', () => {
  expect(chunkRows([1, 2, 3], 2)).toEqual([[1, 2], [3]]);
  expect(chunkRows([1, 2], 0)).toEqual([[1], [2]]);
  expect(chunkRows([1, 2], Number.NaN)).toEqual([[1], [2]]);
});

describe('Touchline score and match notes', () => {
  it('distinguishes a genuine zero score, a missing estimate and a provisional bonus', () => {
    const markup = renderToStaticMarkup(
      <TamaguiProvider config={config} defaultTheme="touchline">
        <LocaleProvider>
          <TouchlineScore
            points={0}
            latest={undefined}
            hero={{
              heroRank: null,
              currentGw: 17,
              isSettled: false,
              movementLabel: null,
              shouldShowPostSubs: false,
            }}
            leagues={undefined}
          />
          <TouchlineMatchNote latest={undefined} provisionalBonusTotal={3} captain={undefined} />
        </LocaleProvider>
      </TamaguiProvider>
    );
    expect(markup).toContain('Est. live rank');
    expect(markup).toContain('>0<');
    expect(markup).toContain('>—<');
    expect(markup).not.toContain('href="/leagues"');
    expect(markup).toContain('Projected bonus 3');
  });
});

it('opens Frank’s Tuesday cover around actual advice and omits the gameweek until available', () => {
  function render(gameweek: number | undefined) {
    return renderToStaticMarkup(
      <TamaguiProvider config={config} defaultTheme="touchline">
        <LocaleProvider>
          <TouchlineFrankPage gameweek={gameweek}>Armband advice</TouchlineFrankPage>
        </LocaleProvider>
      </TamaguiProvider>
    );
  }
  expect(render(undefined)).not.toContain('GW17');
  const filled = render(17);
  expect(filled).toContain('GW17');
  expect(filled).toContain('frank-tuesday-640.webp');
  expect(filled).toContain('Armband advice');
  expect(filled).toContain('AI gaffer');
});

it('links the real first mini-league and celebrates a scoring captain using the actual event delta', () => {
  const markup = renderToStaticMarkup(
    <TamaguiProvider config={config} defaultTheme="touchline">
      <LocaleProvider>
        <TouchlineScore
          points={61}
          latest={undefined}
          hero={{
            heroRank: 412300,
            currentGw: 17,
            isSettled: false,
            movementLabel: '↑ 30,500',
            shouldShowPostSubs: false,
          }}
          leagues={[
            { id: 1, league_type: 's', name: 'Overall', entry_rank: 412300, short_name: null },
            { id: 2, league_type: 'x', name: 'Saturday table', entry_rank: 2, short_name: null },
          ]}
        />
        <TouchlineMatchNote
          latest={{
            id: 'goal',
            elementId: 1,
            playerName: 'Okafor',
            kind: 'goal',
            isCaptain: true,
            onBench: false,
            pointsDelta: 8,
          }}
          provisionalBonusTotal={0}
          captain={undefined}
        />
      </LocaleProvider>
    </TamaguiProvider>
  );
  expect(markup).toContain('href="/leagues"');
  expect(markup).toContain('Saturday table');
  expect(markup).toContain('2nd');
  expect(markup).not.toContain('aria-label="Saturday table');
  expect(markup).toContain('frank-celebrates-small.webp');
  expect(markup).toContain('Goal · Okafor · your captain · +8');
});
