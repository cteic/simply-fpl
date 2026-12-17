import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, expect } from 'vitest';

import { createFplClient } from '@simplyfpl/fpl-client';
import type { FplEntryGameweekPicks, FplLeagueStanding } from '@simplyfpl/types';

import { selectDifferentialsTarget } from './differentials-target';
import type { DifferentialsTarget } from './differentials-target';
import { partitionResults } from './use-rival-picks';

const WORKER_URL = 'http://localhost:8787';
const GW = 12;

function makePicks(entryId: number): FplEntryGameweekPicks {
  return {
    active_chip: null,
    automatic_subs: [],
    entry_history: {
      event: GW,
      points: 50,
      total_points: 600,
      rank: 1000,
      rank_sort: 1000,
      overall_rank: 500000,
      event_transfers: 0,
      event_transfers_cost: 0,
      points_on_bench: 4,
    },
    picks: [
      { element: entryId, position: 1, multiplier: 2, is_captain: true, is_vice_captain: false },
    ],
  };
}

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
    event_total: 50,
  };
}

const failingEntryIds = new Set<number>();

const server = setupServer(
  http.get(`${WORKER_URL}/fpl/entry/:entryId/event/:eventId/picks/`, ({ params }) => {
    const entryId = Number(params['entryId']);
    if (failingEntryIds.has(entryId)) return new HttpResponse(null, { status: 404 });
    return HttpResponse.json(makePicks(entryId));
  })
);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const client = createFplClient({ baseUrl: WORKER_URL });

async function fetchAllPicks(entryIds: number[]) {
  const settled = await Promise.allSettled(entryIds.map((id) => client.getEntryPicks(id, GW)));
  const results = settled.map((result) =>
    result.status === 'fulfilled'
      ? { status: 'success' as const, data: result.value, error: undefined }
      : { status: 'error' as const, data: undefined, error: result.reason }
  );
  return partitionResults(results, entryIds);
}

const feature = await loadFeature('./differentials-target.feature');

describeFeature(feature, ({ BeforeEachScenario, Scenario }) => {
  let userEntryId = 0;
  let userRank = 0;
  let rivals: FplLeagueStanding[] = [];
  let target: DifferentialsTarget | null = null;

  BeforeEachScenario(() => {
    failingEntryIds.clear();
    rivals = [];
    target = null;
  });

  function givenUser(entry: string, rank: string) {
    userEntryId = Number(entry);
    userRank = Number(rank);
  }

  function givenRival(entry: string, name: string, rank: string) {
    rivals.push(makeStanding(Number(entry), name, Number(rank)));
  }

  async function whenFetchedAndSelected() {
    const ids = [userEntryId, ...rivals.map((r) => r.entry)];
    const { data, errors } = await fetchAllPicks(ids);
    target = selectDifferentialsTarget({
      userEntryId,
      userRank,
      rivalStandings: rivals,
      picksMap: data,
      picksErrors: errors,
      userPicks: data.get(userEntryId) ?? null,
    });
  }

  function failedNames(): string {
    return (target?.failedRivals ?? []).map((r) => r.player_name).join(', ');
  }

  function comparedName(): string | null {
    return target?.kind === 'compare' ? target.rival.player_name : null;
  }

  Scenario('The only rival above you fails to load', ({ Given, And, When, Then }) => {
    Given('I am entry 100 at rank 2', () => givenUser('100', '2'));
    And('rival entry 200 "Bob Rival" is at rank 1', () => givenRival('200', 'Bob Rival', '1'));
    And('the API returns 404 for the picks of entry 200', () => {
      failingEntryIds.add(200);
    });
    When('the rival picks are fetched and the differentials target is selected', async () => {
      await whenFetchedAndSelected();
    });
    Then('the differentials target is "failed"', () => {
      expect(target?.kind).toBe('failed');
    });
    And('the failed rivals are "Bob Rival"', () => {
      expect(failedNames()).toBe('Bob Rival');
    });
  });

  Scenario(
    'The nearest rival fails and a rival further above loads',
    ({ Given, And, When, Then }) => {
      Given('I am entry 100 at rank 3', () => givenUser('100', '3'));
      And('rival entry 200 "Bob Rival" is at rank 2', () => givenRival('200', 'Bob Rival', '2'));
      And('rival entry 300 "Cat Rival" is at rank 1', () => givenRival('300', 'Cat Rival', '1'));
      And('the API returns 404 for the picks of entry 200', () => {
        failingEntryIds.add(200);
      });
      When('the rival picks are fetched and the differentials target is selected', async () => {
        await whenFetchedAndSelected();
      });
      Then('the differentials target is "compare"', () => {
        expect(target?.kind).toBe('compare');
      });
      And('the differentials compare against "Cat Rival"', () => {
        expect(comparedName()).toBe('Cat Rival');
      });
      And('the failed rivals are "Bob Rival"', () => {
        expect(failedNames()).toBe('Bob Rival');
      });
    }
  );

  Scenario('Every rival above you loads', ({ Given, And, When, Then }) => {
    Given('I am entry 100 at rank 2', () => givenUser('100', '2'));
    And('rival entry 200 "Bob Rival" is at rank 1', () => givenRival('200', 'Bob Rival', '1'));
    When('the rival picks are fetched and the differentials target is selected', async () => {
      await whenFetchedAndSelected();
    });
    Then('the differentials target is "compare"', () => {
      expect(target?.kind).toBe('compare');
    });
    And('the differentials compare against "Bob Rival"', () => {
      expect(comparedName()).toBe('Bob Rival');
    });
    And('no rivals failed to load', () => {
      expect(failedNames()).toBe('');
    });
  });

  Scenario('Rival picks still in flight keep the card loading', ({ Given, And, When, Then }) => {
    Given('I am entry 100 at rank 2', () => givenUser('100', '2'));
    And('rival entry 200 "Bob Rival" is at rank 1', () => givenRival('200', 'Bob Rival', '1'));
    When('the differentials target is selected before the rival picks arrive', () => {
      target = selectDifferentialsTarget({
        userEntryId,
        userRank,
        rivalStandings: rivals,
        picksMap: new Map(),
        picksErrors: new Map(),
        userPicks: makePicks(userEntryId),
      });
    });
    Then('the differentials target is "loading"', () => {
      expect(target?.kind).toBe('loading');
    });
  });
  Scenario(
    'The nearest rival is still loading and a rival further above has loaded',
    ({ Given, And, When, Then }) => {
      Given('I am entry 100 at rank 3', () => givenUser('100', '3'));
      And('rival entry 200 "Bob Rival" is at rank 2', () => givenRival('200', 'Bob Rival', '2'));
      And('rival entry 300 "Cat Rival" is at rank 1', () => givenRival('300', 'Cat Rival', '1'));
      When('the differentials target is selected with only the picks of entry 300 loaded', () => {
        target = selectDifferentialsTarget({
          userEntryId,
          userRank,
          rivalStandings: rivals,
          picksMap: new Map([
            [userEntryId, makePicks(userEntryId)],
            [300, makePicks(300)],
          ]),
          picksErrors: new Map(),
          userPicks: makePicks(userEntryId),
        });
      });
      Then('the differentials target is "compare"', () => {
        expect(target?.kind).toBe('compare');
      });
      And('the differentials compare against "Cat Rival"', () => {
        expect(comparedName()).toBe('Cat Rival');
      });
    }
  );

  Scenario(
    'The nearest rival fails and a rival further above is still loading',
    ({ Given, And, When, Then }) => {
      Given('I am entry 100 at rank 3', () => givenUser('100', '3'));
      And('rival entry 200 "Bob Rival" is at rank 2', () => givenRival('200', 'Bob Rival', '2'));
      And('rival entry 300 "Cat Rival" is at rank 1', () => givenRival('300', 'Cat Rival', '1'));
      When(
        'the differentials target is selected with the picks of entry 200 failed and entry 300 pending',
        () => {
          target = selectDifferentialsTarget({
            userEntryId,
            userRank,
            rivalStandings: rivals,
            picksMap: new Map([[userEntryId, makePicks(userEntryId)]]),
            picksErrors: new Map([[200, new Error('FPL API error: 404 Not Found')]]),
            userPicks: makePicks(userEntryId),
          });
        }
      );
      Then('the differentials target is "loading"', () => {
        expect(target?.kind).toBe('loading');
      });
    }
  );

  Scenario('My own picks fail to load', ({ Given, And, When, Then }) => {
    Given('I am entry 100 at rank 2', () => givenUser('100', '2'));
    And('rival entry 200 "Bob Rival" is at rank 1', () => givenRival('200', 'Bob Rival', '1'));
    And('the API returns 404 for the picks of entry 100', () => {
      failingEntryIds.add(100);
    });
    And('the API returns 404 for the picks of entry 200', () => {
      failingEntryIds.add(200);
    });
    When('the rival picks are fetched and the differentials target is selected', async () => {
      await whenFetchedAndSelected();
    });
    Then('the differentials target is "failed"', () => {
      expect(target?.kind).toBe('failed');
    });
    And('the failure includes my own picks', () => {
      expect(target?.kind === 'failed' && target.ownPicksFailed).toBe(true);
    });
  });
});
