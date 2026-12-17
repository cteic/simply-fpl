import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import { loadLocale, t } from '@simplyfpl/i18n';
import type { SupportedLocale } from '@simplyfpl/i18n';
import type { FplEntryGameweekPicks, FplLeagueStanding } from '@simplyfpl/types';

import { selectDifferentialsPanelState } from './differentials-panel-state';
import type { DifferentialsPanelState } from './differentials-panel-state';

const feature = await loadFeature('./differentials-panel-state.feature');

const USER_ENTRY = 100;
const USER_RANK = 3;

function makeStanding(entry: number, rank: number, playerName: string): FplLeagueStanding {
  return {
    id: entry,
    entry,
    entry_name: `Team ${entry}`,
    player_name: playerName,
    rank,
    last_rank: rank,
    rank_sort: rank,
    total: 1000 - rank,
    event_total: 60 - rank,
  };
}

function makePicks(captain: number): FplEntryGameweekPicks {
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
    picks: [
      { element: captain, position: 1, multiplier: 2, is_captain: true, is_vice_captain: false },
    ],
  };
}

describeFeature(feature, ({ Background, Scenario }) => {
  let rivalStandings: FplLeagueStanding[] = [];
  let picksMap = new Map<number, FplEntryGameweekPicks>();
  let picksErrors = new Map<number, Error>();
  let userPicks: FplEntryGameweekPicks | null = null;
  let state: DifferentialsPanelState;
  let locale: SupportedLocale = 'en';

  function loadPicks(entry: number) {
    picksMap.set(entry, makePicks(entry));
  }

  function failPicks(entry: number) {
    picksErrors.set(entry, new Error(`picks for ${entry}: 404`));
  }

  function loadOwnPicks() {
    userPicks = makePicks(USER_ENTRY);
    picksMap.set(USER_ENTRY, userPicks);
  }

  function selectState() {
    state = selectDifferentialsPanelState(
      {
        userEntryId: USER_ENTRY,
        userRank: USER_RANK,
        rivalStandings,
        picksMap,
        picksErrors,
        userPicks,
      },
      locale
    );
  }

  function expectCompare(playerName: string) {
    expect(state.kind).toBe('compare');
    if (state.kind === 'compare') expect(state.rival.player_name).toBe(playerName);
  }

  function expectNotice(notice: string | null) {
    expect(state.kind).toBe('compare');
    if (state.kind === 'compare') expect(state.notice).toBe(notice);
  }

  function expectStatus(message: string, tone: 'muted' | 'danger') {
    expect(state).toEqual({ kind: 'status', message, tone });
  }

  Background(({ Given, And }) => {
    Given('I am entry 100 at rank 3', () => {
      rivalStandings = [];
      picksMap = new Map();
      picksErrors = new Map();
      userPicks = null;
      locale = 'en';
    });
    And('rival entry 200 "Bob Rival" is at rank 2', () => {
      rivalStandings.push(makeStanding(200, 2, 'Bob Rival'));
    });
    And('rival entry 300 "Cat Rival" is at rank 1', () => {
      rivalStandings.push(makeStanding(300, 1, 'Cat Rival'));
    });
  });

  Scenario('Every rival above me loads', ({ Given, And, When, Then }) => {
    Given('my picks have loaded', loadOwnPicks);
    And('the picks of entry 200 have loaded', () => loadPicks(200));
    And('the picks of entry 300 have loaded', () => loadPicks(300));
    When('the differentials panel state is selected', selectState);
    Then('the panel compares against "Bob Rival"', () => expectCompare('Bob Rival'));
    And('the panel shows no notice', () => expectNotice(null));
  });

  Scenario(
    'The nearest rival fails and a rival further above loads',
    ({ Given, And, When, Then }) => {
      Given('my picks have loaded', loadOwnPicks);
      And('the picks of entry 200 failed', () => failPicks(200));
      And('the picks of entry 300 have loaded', () => loadPicks(300));
      When('the differentials panel state is selected', selectState);
      Then('the panel compares against "Cat Rival"', () => expectCompare('Cat Rival'));
      And('the panel notice reads "Couldn\'t load picks for Bob Rival."', () =>
        expectNotice("Couldn't load picks for Bob Rival.")
      );
    }
  );

  Scenario(
    'The nearest rival is pending and a rival further above loads',
    ({ Given, And, When, Then }) => {
      Given('my picks have loaded', loadOwnPicks);
      And('the picks of entry 300 have loaded', () => loadPicks(300));
      When('the differentials panel state is selected', selectState);
      Then('the panel compares against "Cat Rival"', () => expectCompare('Cat Rival'));
      And('the panel shows no notice', () => expectNotice(null));
    }
  );

  Scenario('Every rival above me fails', ({ Given, And, When, Then }) => {
    Given('my picks have loaded', loadOwnPicks);
    And('the picks of entry 200 failed', () => failPicks(200));
    And('the picks of entry 300 failed', () => failPicks(300));
    When('the differentials panel state is selected', selectState);
    Then('the panel shows the error "Couldn\'t load picks for Cat Rival, Bob Rival."', () =>
      expectStatus("Couldn't load picks for Cat Rival, Bob Rival.", 'danger')
    );
  });

  Scenario(
    'The nearest rival fails and a rival further above is still pending',
    ({ Given, And, When, Then }) => {
      Given('my picks have loaded', loadOwnPicks);
      And('the picks of entry 200 failed', () => failPicks(200));
      When('the differentials panel state is selected', selectState);
      Then('the panel shows the status "Loading rival picks…"', () =>
        expectStatus('Loading rival picks…', 'muted')
      );
    }
  );

  Scenario('My own picks fail to load', ({ Given, And, When, Then }) => {
    Given('my picks failed', () => failPicks(USER_ENTRY));
    And('the picks of entry 200 have loaded', () => loadPicks(200));
    And('the picks of entry 300 have loaded', () => loadPicks(300));
    When('the differentials panel state is selected', selectState);
    Then('the panel shows the error "Couldn\'t load picks right now. Try again in a moment."', () =>
      expectStatus("Couldn't load picks right now. Try again in a moment.", 'danger')
    );
  });

  Scenario('The panel follows the selected language', ({ Given, And, When, Then }) => {
    Given('the selected language is German', async () => {
      await loadLocale('de');
      locale = 'de';
    });
    And('my picks failed', () => failPicks(USER_ENTRY));
    When('the differentials panel state is selected', selectState);
    Then('the panel shows the error in German', () => {
      const german = t('rivals.picks_error', undefined, 'de');
      expect(german).not.toBe(t('rivals.picks_error'));
      expectStatus(german, 'danger');
    });
  });
});
