import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect, vi } from 'vitest';

import {
  createAnthropicModule,
  createSupabaseAdminModule,
  createSupabaseServerModule,
  drainStream,
  importRoute,
  makeRequest,
  parseSseEvents,
  resetFrankAskState,
  seedRows,
  state,
} from './__tests__/frank-ask-harness';

const feature = await loadFeature('./frank-ask-budget.feature');

vi.mock('@anthropic-ai/sdk', () => createAnthropicModule());

vi.mock('@/lib/supabase-server', () => createSupabaseServerModule());

vi.mock('@/lib/supabase-admin', () => createSupabaseAdminModule());

describeFeature(feature, ({ Scenario, BeforeEachScenario }) => {
  BeforeEachScenario(() => {
    resetFrankAskState();
  });

  Scenario(
    'the daily budget ends up holding what the answer really cost',
    ({ Given, When, Then }) => {
      Given('a signed-in Ultimate user with 0 queries this month', () => {
        seedRows(0);
      });

      When('they ask Frank a question', async () => {
        const { POST } = await importRoute();
        await drainStream(await POST(makeRequest()));
      });

      Then('the daily budget holds the tokens the answer used', () => {
        // The mock stream reports 10 tokens in and 20 out. The 6,000-token
        // estimate reserved up front must be replaced by that, not added to it.
        expect(state.budgetReserved).toBe(30);
      });
    }
  );

  Scenario(
    'a request the daily budget cannot cover makes no AI call',
    ({ Given, And, When, Then }) => {
      let response: Response | null = null;
      let body: { advice?: string } = {};

      Given('a signed-in Ultimate user with 0 queries this month', () => {
        seedRows(0);
      });

      And('the daily token budget is nearly spent', () => {
        vi.stubEnv('FRANK_DAILY_SPEND_CAP_TOKENS', '10000');
        state.budgetReserved = 9000;
      });

      When('they ask Frank a question', async () => {
        const { POST } = await importRoute();
        response = await POST(makeRequest());
        body = (await response.json()) as { advice?: string };
      });

      Then('no AI call is made', () => {
        expect(state.mockAnthropicStream).not.toHaveBeenCalled();
      });

      And('the reply says the daily budget is reached', () => {
        expect(body.advice).toContain('Daily AI budget reached');
      });

      And('no quota row is left behind', () => {
        // The question was never answered, so it must not count against the
        // user's monthly allowance, and the budget must be untouched.
        expect(state.frankRows).toHaveLength(0);
        expect(state.budgetReserved).toBe(9000);
      });
    }
  );

  Scenario('concurrent asks cannot spend past the daily budget', ({ Given, And, When, Then }) => {
    Given('a signed-in Ultimate user with 0 queries this month', () => {
      seedRows(0);
    });

    And('the daily token budget has room for exactly one question', () => {
      vi.stubEnv('FRANK_DAILY_SPEND_CAP_TOKENS', '6000');
    });

    When('they ask Frank two questions concurrently', async () => {
      const { POST } = await importRoute();
      const responses = await Promise.all([POST(makeRequest('one?')), POST(makeRequest('two?'))]);
      await Promise.all(
        responses.map((r) =>
          r.headers.get('content-type')?.includes('text/event-stream') ? drainStream(r) : r.text()
        )
      );
    });

    Then('exactly one AI call is made', () => {
      expect(state.mockAnthropicStream).toHaveBeenCalledTimes(1);
    });
  });

  Scenario('an AI failure hands the daily reservation back', ({ Given, And, When, Then }) => {
    Given('a signed-in Ultimate user with 0 queries this month', () => {
      seedRows(0);
    });

    And('the AI service is failing', () => {
      state.mockAnthropicStream = vi.fn().mockImplementation(() => {
        throw new Error('upstream down');
      });
    });

    When('they ask Frank a question', async () => {
      const { POST } = await importRoute();
      await drainStream(await POST(makeRequest()));
    });

    Then('the daily budget holds nothing', () => {
      expect(state.budgetReserved).toBe(0);
    });
  });

  Scenario(
    'Frank still answers when the budget function is not deployed',
    ({ Given, And, When, Then }) => {
      Given('a signed-in Ultimate user with 0 queries this month', () => {
        seedRows(0);
      });

      And('the budget function is unavailable', () => {
        state.isBudgetUnavailable = true;
      });

      When('they ask Frank a question', async () => {
        const { POST } = await importRoute();
        await drainStream(await POST(makeRequest()));
      });

      Then('exactly one AI call is made', () => {
        // Deploying the code ahead of the migration must not take Frank down.
        expect(state.mockAnthropicStream).toHaveBeenCalledTimes(1);
        expect(state.budgetReserved).toBe(0);
      });
    }
  );

  Scenario(
    'a free user is turned away while the free tier is off',
    ({ Given, When, Then, And }) => {
      let response: Response | null = null;

      Given('a signed-in free user with 0 queries this week', () => {
        state.profileTier = 'free';
        seedRows(0);
      });

      When('they ask Frank a question', async () => {
        const { POST } = await importRoute();
        response = await POST(makeRequest());
      });

      Then('the response status is 402', () => {
        expect(response?.status).toBe(402);
      });

      And('no AI call is made', () => {
        expect(state.mockAnthropicStream).not.toHaveBeenCalled();
      });
    }
  );

  Scenario('a free user gets an answer once the free tier is on', ({ Given, And, When, Then }) => {
    let sseText = '';

    Given('a signed-in free user with 0 queries this week', () => {
      state.profileTier = 'free';
      seedRows(0);
    });

    And('the free tier is switched on', () => {
      vi.stubEnv('FEATURE_FRANK_FREE_TIER', 'true');
    });

    When('they ask Frank a question', async () => {
      const { POST } = await importRoute();
      sseText = await drainStream(await POST(makeRequest()));
    });

    Then('exactly one AI call is made', () => {
      expect(state.mockAnthropicStream).toHaveBeenCalledTimes(1);
    });

    And('the reply reports the weekly free allowance', () => {
      const done = parseSseEvents(sseText).find((e) => e.event === 'done');
      const data = done?.data as { used: number; softCap: number; hardCap: number };
      expect(data.used).toBe(1);
      expect(data.hardCap).toBe(3);
      expect(data.softCap).toBe(2);
    });
  });

  Scenario(
    "a free user who has used the week's allowance is told what would lift it",
    ({ Given, And, When, Then }) => {
      let response: Response | null = null;
      let body: { error?: string; period?: string; upgradeTo?: string; limit?: number } = {};

      Given('a signed-in free user with 3 queries this week', () => {
        state.profileTier = 'free';
        seedRows(3);
      });

      And('the free tier is switched on', () => {
        vi.stubEnv('FEATURE_FRANK_FREE_TIER', 'true');
      });

      When('they ask Frank a question', async () => {
        const { POST } = await importRoute();
        response = await POST(makeRequest());
        body = (await response.json()) as typeof body;
      });

      Then('the response status is 429', () => {
        expect(response?.status).toBe(429);
      });

      And('no AI call is made', () => {
        expect(state.mockAnthropicStream).not.toHaveBeenCalled();
      });

      And('the reply names the weekly limit and the tier that lifts it', () => {
        expect(body.period).toBe('week');
        expect(body.limit).toBe(3);
        expect(body.upgradeTo).toBe('pro');
        expect(body.error).toBe('Weekly quota reached');
      });
    }
  );
});
