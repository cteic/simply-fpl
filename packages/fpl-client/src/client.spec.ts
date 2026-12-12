import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { http, HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, expect } from 'vitest';

import type {
  FplBootstrapStatic,
  FplEntry,
  FplEntryHistory,
  FplEntryTransfer,
  FplLiveGameweek,
  RivalProfileResponse,
} from '@simplyfpl/types';

import { createFplClient } from './client';
import { entryHistory, rivalProfileResponse } from './test/fixtures';
import { server } from './test/server';

const feature = await loadFeature('./client.feature');

const BASE = 'http://localhost:8787';
const client = createFplClient({ baseUrl: BASE });

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describeFeature(feature, ({ Scenario }) => {
  Scenario('Fetch bootstrap static data via Worker proxy', ({ Given, When, Then }) => {
    let result: FplBootstrapStatic;

    Given('the Worker proxy is returning bootstrap static data', () => {});

    When('I call getBootstrapStatic', async () => {
      result = await client.getBootstrapStatic();
    });

    Then('I receive a response containing events and elements', () => {
      expect(Array.isArray(result.events)).toBe(true);
      expect(Array.isArray(result.elements)).toBe(true);
      expect(result.events.length).toBeGreaterThan(0);
    });
  });

  Scenario('Fetch live gameweek data via Worker proxy', ({ Given, When, Then }) => {
    let result: FplLiveGameweek;

    Given('the Worker proxy is returning live gameweek data for event 1', () => {});

    When('I call getLiveGameweek for event 1', async () => {
      result = await client.getLiveGameweek(1);
    });

    Then('I receive live element scores', () => {
      expect(Array.isArray(result.elements)).toBe(true);
      expect(result.elements.length).toBeGreaterThan(0);
    });
  });

  Scenario('Fetch manager entry via Worker proxy', ({ Given, When, Then }) => {
    let result: FplEntry;

    Given('the Worker proxy is returning entry data for manager 12345', () => {});

    When('I call getEntry for manager 12345', async () => {
      result = await client.getEntry(12345);
    });

    Then('I receive the manager name and overall rank', () => {
      expect(result.player_first_name).toBeDefined();
      expect(result.summary_overall_rank).toBeGreaterThan(0);
    });
  });

  Scenario("Fetch a manager's season history via Worker proxy", ({ Given, When, Then, And }) => {
    let result: FplEntryHistory;

    Given('the Worker proxy is returning season history for manager 12345', () => {});

    When('I call getEntryHistory for manager 12345', async () => {
      result = await client.getEntryHistory(12345);
    });

    Then('I receive one row per gameweek played', () => {
      expect(result.current.map((row) => row.event)).toEqual([1, 2]);
      expect(result.current[1]?.event_transfers_cost).toBe(4);
    });

    And('I receive the chips the manager has played', () => {
      expect(result.chips).toEqual([
        { name: 'wildcard', time: '2025-09-09T19:38:06.096683Z', event: 2 },
      ]);
    });
  });

  Scenario("Fetch a manager's transfers via Worker proxy", ({ Given, When, Then }) => {
    let result: FplEntryTransfer[];

    Given('the Worker proxy is returning transfers for manager 12345', () => {});

    When('I call getEntryTransfers for manager 12345', async () => {
      result = await client.getEntryTransfers(12345);
    });

    Then('I receive each transfer with the players in and out and its time', () => {
      expect(result).toHaveLength(2);
      expect(result[0]).toMatchObject({
        element_in: 2,
        element_out: 3,
        event: 2,
        time: '2025-08-21T18:02:11.123456Z',
      });
    });
  });

  Scenario('A manager with no transfers returns an empty list', ({ Given, When, Then }) => {
    let result: FplEntryTransfer[];

    Given('the Worker proxy is returning no transfers for manager 12345', () => {});

    When('I call getEntryTransfers for manager 12345', async () => {
      server.use(http.get(`${BASE}/fpl/entry/:entryId/transfers/`, () => HttpResponse.json([])));
      result = await client.getEntryTransfers(12345);
    });

    Then('I receive an empty list of transfers', () => {
      expect(result).toEqual([]);
    });
  });

  Scenario('A malformed transfers response is rejected', ({ Given, When, Then }) => {
    let caughtError: Error | null = null;

    Given('the Worker proxy returns transfers with a missing player id', () => {});

    When('I call getEntryTransfers and it fails', async () => {
      server.use(
        http.get(`${BASE}/fpl/entry/:entryId/transfers/`, () =>
          HttpResponse.json([{ element_out: 3, event: 2, time: '2025-08-21T18:02:11Z' }])
        )
      );
      try {
        await client.getEntryTransfers(12345);
      } catch (e) {
        caughtError = e instanceof Error ? e : new Error(String(e));
      }
    });

    Then('an error naming the unexpected response shape is thrown', () => {
      expect(caughtError?.message).toMatch('unexpected response shape');
      expect(caughtError?.message).toMatch('/fpl/entry/12345/transfers/');
    });
  });

  Scenario('A malformed history response is rejected', ({ Given, When, Then }) => {
    let caughtError: Error | null = null;

    Given('the Worker proxy returns a history payload with no gameweek rows', () => {});

    When('I call getEntryHistory and it fails', async () => {
      server.use(
        http.get(`${BASE}/fpl/entry/:entryId/history/`, () =>
          HttpResponse.json({ past: [], chips: [] })
        )
      );
      try {
        await client.getEntryHistory(12345);
      } catch (e) {
        caughtError = e instanceof Error ? e : new Error(String(e));
      }
    });

    Then('an error naming the unexpected response shape is thrown', () => {
      expect(caughtError?.message).toMatch('unexpected response shape');
      expect(caughtError?.message).toMatch('/fpl/entry/12345/history/');
    });
  });

  Scenario('A history row with no bench points is rejected', ({ Given, When, Then }) => {
    let caughtError: Error | null = null;

    Given('the Worker proxy returns a history row with no bench points', () => {});

    When('I call getEntryHistory and it fails', async () => {
      const rowsWithoutBench = entryHistory.current.map((row) => ({
        event: row.event,
        points: row.points,
        total_points: row.total_points,
        event_transfers: row.event_transfers,
        event_transfers_cost: row.event_transfers_cost,
      }));
      server.use(
        http.get(`${BASE}/fpl/entry/:entryId/history/`, () =>
          HttpResponse.json({ ...entryHistory, current: rowsWithoutBench })
        )
      );
      try {
        await client.getEntryHistory(12345);
      } catch (e) {
        caughtError = e instanceof Error ? e : new Error(String(e));
      }
    });

    Then('an error naming the unexpected response shape is thrown', () => {
      expect(caughtError?.message).toMatch('unexpected response shape');
      expect(caughtError?.message).toMatch('/fpl/entry/12345/history/');
    });
  });

  Scenario("Fetch a rival's profile via the Worker", ({ Given, When, Then, And }) => {
    let result: RivalProfileResponse;
    let requestedUser: string | null = null;

    Given('the Worker is returning a rival profile for manager 777', () => {});

    When('I call getRivalProfile for manager 777 as viewer 12345', async () => {
      server.use(
        http.get(`${BASE}/rival-profile/:entryId`, ({ request }) => {
          requestedUser = new URL(request.url).searchParams.get('user');
          return HttpResponse.json(rivalProfileResponse);
        })
      );
      result = await client.getRivalProfile(777, 12345);
    });

    Then("I receive the rival's profile and predicted captain", () => {
      expect(result.profile.captainLoyalty).toBe(0.79);
      expect(result.captainCall).toEqual({
        element: 1,
        reason: 'loyal-most-owned',
        confidence: 'likely',
      });
    });

    And('the request named viewer 12345', () => {
      expect(requestedUser).toBe('12345');
    });
  });

  Scenario('A rival profile with a malformed list item is rejected', ({ Given, When, Then }) => {
    const malformedLists: Record<string, unknown[]> = {
      favouriteCaptains: [null],
      chipsUsed: [false],
      chipsLeft: [1],
      flaggedStarters: ['2'],
    };
    const messages: string[] = [];

    Given('the Worker returns rival profiles that each hold one malformed list item', () => {});

    When('I call getRivalProfile for each of them', async () => {
      for (const [field, list] of Object.entries(malformedLists)) {
        server.use(
          http.get(`${BASE}/rival-profile/:entryId`, () =>
            HttpResponse.json({
              ...rivalProfileResponse,
              profile: { ...rivalProfileResponse.profile, [field]: list },
            })
          )
        );
        try {
          await client.getRivalProfile(777);
          messages.push(`${field} was accepted`);
        } catch (e) {
          messages.push(e instanceof Error ? e.message : String(e));
        }
      }
    });

    Then('every call throws an error naming the unexpected response shape', () => {
      expect(messages).toHaveLength(4);
      for (const message of messages) {
        expect(message).toMatch('unexpected response shape');
      }
    });
  });

  Scenario('A rival profile with empty lists is accepted', ({ Given, When, Then }) => {
    let result: RivalProfileResponse;

    Given('the Worker returns a rival profile whose lists are all empty', () => {});

    When('I call getRivalProfile for manager 777', async () => {
      server.use(
        http.get(`${BASE}/rival-profile/:entryId`, () =>
          HttpResponse.json({
            ...rivalProfileResponse,
            profile: {
              ...rivalProfileResponse.profile,
              favouriteCaptains: [],
              chipsUsed: [],
              chipsLeft: [],
              flaggedStarters: [],
            },
          })
        )
      );
      result = await client.getRivalProfile(777);
    });

    Then('I receive a profile with no favourite captains', () => {
      expect(result.profile.favouriteCaptains).toEqual([]);
    });
  });

  Scenario('A malformed rival profile response is rejected', ({ Given, When, Then }) => {
    let caughtError: Error | null = null;

    Given('the Worker returns a rival profile with no captain call', () => {});

    When('I call getRivalProfile and it fails', async () => {
      server.use(
        http.get(`${BASE}/rival-profile/:entryId`, () =>
          HttpResponse.json({ entryId: 777, gw: 15, profile: rivalProfileResponse.profile })
        )
      );
      try {
        await client.getRivalProfile(777);
      } catch (e) {
        caughtError = e instanceof Error ? e : new Error(String(e));
      }
    });

    Then('an error naming the unexpected response shape is thrown', () => {
      expect(caughtError?.message).toMatch('unexpected response shape');
      expect(caughtError?.message).toMatch('/rival-profile/777');
    });
  });

  Scenario('Failed request throws a descriptive error', ({ Given, When, Then }) => {
    let caughtError: Error | null = null;

    Given('the Worker proxy returns a 500 error', () => {});

    When('I call getBootstrapStatic and it fails', async () => {
      server.use(
        http.get(`${BASE}/fpl/bootstrap-static-slim`, () => new HttpResponse(null, { status: 500 }))
      );
      try {
        await client.getBootstrapStatic();
      } catch (e) {
        caughtError = e instanceof Error ? e : new Error(String(e));
      }
    });

    Then('an error containing the status code is thrown', () => {
      expect(caughtError).not.toBeNull();
      expect(caughtError?.message).toMatch('500');
    });
  });
});
