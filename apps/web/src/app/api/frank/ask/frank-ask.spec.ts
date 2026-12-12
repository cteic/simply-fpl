import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect, vi } from 'vitest';

import {
  createAnthropicModule,
  createSupabaseAdminModule,
  createSupabaseServerModule,
  drainStream,
  importRoute,
  makeRequest,
  MockMessageStream,
  parseSseEvents,
  resetFrankAskState,
  seedRows,
  state,
} from './__tests__/frank-ask-harness';

const feature = await loadFeature('./frank-ask.feature');

vi.mock('@anthropic-ai/sdk', () => createAnthropicModule());

vi.mock('@/lib/supabase-server', () => createSupabaseServerModule());

vi.mock('@/lib/supabase-admin', () => createSupabaseAdminModule());

describeFeature(feature, ({ Scenario, BeforeEachScenario }) => {
  BeforeEachScenario(() => {
    resetFrankAskState();
  });

  Scenario(
    'a user under quota gets an answer and the reservation stores the response',
    ({ Given, When, Then, And }) => {
      let response: Response | null = null;
      let sseText = '';

      Given('a signed-in Ultimate user with 0 queries this month', () => {
        seedRows(0);
      });

      When('they ask Frank a question', async () => {
        const { POST } = await importRoute();
        response = await POST(makeRequest());
        sseText = await drainStream(response);
      });

      Then('the response is a stream', () => {
        expect(response?.headers.get('content-type')).toContain('text/event-stream');
      });

      And("the stream contains a done event with Frank's advice", () => {
        const events = parseSseEvents(sseText);
        const done = events.find((e) => e.event === 'done');
        expect(done).toBeDefined();
        expect((done?.data as { advice: string }).advice).toBe('Captain Salah.');
      });

      And('exactly one AI call is made', () => {
        expect(state.mockAnthropicStream).toHaveBeenCalledTimes(1);
      });

      And('the stored query row contains the response', () => {
        expect(state.frankRows).toHaveLength(1);
        expect(state.frankRows[0]?.response).toMatchObject({ advice: 'Captain Salah.' });
      });
    }
  );

  Scenario(
    'a user at the hard cap is rejected without an AI call',
    ({ Given, When, Then, And }) => {
      let response: Response | null = null;

      Given('a signed-in Ultimate user with 80 queries this month', () => {
        seedRows(80);
      });

      When('they ask Frank a question', async () => {
        const { POST } = await importRoute();
        response = await POST(makeRequest());
      });

      Then('the response status is 429', () => {
        expect(response?.status).toBe(429);
      });

      And('no AI call is made', () => {
        expect(state.mockAnthropicStream).not.toHaveBeenCalled();
      });
    }
  );

  Scenario(
    'concurrent asks at the quota boundary never spend past the hard cap',
    ({ Given, When, Then, And }) => {
      let responses: Response[] = [];

      Given('a signed-in Ultimate user with 79 queries this month', () => {
        seedRows(79);
      });

      When('they ask Frank two questions concurrently', async () => {
        const { POST } = await importRoute();
        const [r1, r2] = await Promise.all([POST(makeRequest()), POST(makeRequest())]);
        responses = [r1, r2];
        for (const r of responses) {
          if (r.headers.get('content-type')?.includes('text/event-stream')) {
            await drainStream(r);
          }
        }
      });

      Then('at most one AI call is made', () => {
        expect(state.mockAnthropicStream.mock.calls.length).toBeLessThanOrEqual(1);
      });

      And('at least one response status is 429', () => {
        const statuses = responses.map((res) => res.status);
        expect(statuses).toContain(429);
      });
    }
  );

  Scenario('an AI service failure releases the quota reservation', ({ Given, And, When, Then }) => {
    let response: Response | null = null;
    let sseText = '';

    Given('a signed-in Ultimate user with 0 queries this month', () => {
      seedRows(0);
    });

    And('the AI service is failing', () => {
      state.mockAnthropicStream = vi.fn().mockReturnValue({
        // eslint-disable-next-line require-yield -- a failing stream rejects before it yields
        async *[Symbol.asyncIterator]() {
          throw new Error('overloaded');
        },
        finalMessage: () => Promise.reject(new Error('overloaded')),
      });
    });

    When('they ask Frank a question', async () => {
      const { POST } = await importRoute();
      response = await POST(makeRequest());
      sseText = await drainStream(response);
    });

    Then('the response is a stream', () => {
      expect(response?.headers.get('content-type')).toContain('text/event-stream');
    });

    And('the stream contains an error event', () => {
      const events = parseSseEvents(sseText);
      expect(events.some((e) => e.event === 'error')).toBe(true);
    });

    And('no query rows remain for the user', () => {
      expect(state.frankRows).toHaveLength(0);
    });
  });

  Scenario(
    'a cached answer is returned as JSON without an AI call',
    ({ Given, And, When, Then }) => {
      let response: Response | null = null;

      Given('a signed-in Ultimate user with 0 queries this month', () => {
        seedRows(0);
      });

      And('the ask-cache has a stored answer for the question', () => {
        state.isCacheHit = true;
      });

      When('they ask Frank a question', async () => {
        const { POST } = await importRoute();
        response = await POST(makeRequest());
      });

      Then('the response is JSON', () => {
        expect(response?.headers.get('content-type')).toContain('application/json');
      });

      And('no AI call is made', () => {
        expect(state.mockAnthropicStream).not.toHaveBeenCalled();
      });
    }
  );

  Scenario('a cache miss triggers a streaming response', ({ Given, And, When, Then }) => {
    let response: Response | null = null;
    let sseText = '';

    Given('a signed-in Ultimate user with 0 queries this month', () => {
      seedRows(0);
    });

    And('the ask-cache has no stored answer', () => {
      state.isCacheHit = false;
    });

    When('they ask Frank a question', async () => {
      const { POST } = await importRoute();
      response = await POST(makeRequest());
      sseText = await drainStream(response);
    });

    Then('the response is a stream', () => {
      expect(response?.headers.get('content-type')).toContain('text/event-stream');
    });

    And("the stream contains a done event with Frank's advice", () => {
      const events = parseSseEvents(sseText);
      const done = events.find((e) => e.event === 'done');
      expect(done).toBeDefined();
      expect((done?.data as { advice: string }).advice).toBeTruthy();
    });

    And('exactly one AI call is made', () => {
      expect(state.mockAnthropicStream).toHaveBeenCalledTimes(1);
    });
  });

  Scenario(
    'an answer that cannot be parsed is not written to the shared cache',
    ({ Given, And, When, Then }) => {
      Given('a signed-in Ultimate user with 0 queries this month', () => {
        seedRows(0);
        vi.stubEnv('FRANK_CACHE_WRITE_SECRET', 'cache-secret');
      });

      And('the model replies with text that is not JSON', () => {
        state.mockAnthropicStream = vi
          .fn()
          .mockReturnValue(new MockMessageStream(['```json\n{"advice": "Captain Salah."}\n```']));
      });

      When('they ask Frank a question', async () => {
        const { POST } = await importRoute();
        await drainStream(await POST(makeRequest()));
      });

      Then('the ask-cache is never written', () => {
        const fetchMock = vi.mocked(fetch);
        const cacheWrites = fetchMock.mock.calls.filter(
          ([url, init]) => String(url).includes('/frank/ask-cache') && init?.method === 'PUT'
        );
        expect(cacheWrites).toHaveLength(0);
      });
    }
  );

  Scenario(
    'a client that disconnects mid-stream keeps its quota reservation',
    ({ Given, When, Then }) => {
      Given('a signed-in Ultimate user with 0 queries this month', () => {
        seedRows(0);
      });

      When('they ask Frank a question and close the stream straight away', async () => {
        const { POST } = await importRoute();
        const response = await POST(makeRequest());
        await response.body?.cancel();
        await vi.waitFor(() => {
          expect(state.frankRows[0]?.tokens_out).toBeDefined();
        });
      });

      Then('the reservation stays and records the token usage', () => {
        expect(state.frankRows).toHaveLength(1);
        expect(state.frankRows[0]?.tokens_in).toBe(10);
        expect(state.frankRows[0]?.tokens_out).toBe(20);
      });
    }
  );
});
