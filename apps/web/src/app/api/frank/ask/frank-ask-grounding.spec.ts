import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect, vi } from 'vitest';

import {
  createAnthropicModule,
  createSupabaseAdminModule,
  createSupabaseServerModule,
  drainStream,
  HAALAND_FACT,
  importRoute,
  makeJsonStream,
  makeRequest,
  parseSseEvents,
  resetFrankAskState,
  seedRows,
  state,
  systemBlocks,
  systemText,
} from './__tests__/frank-ask-harness';

const feature = await loadFeature('./frank-ask-grounding.feature');

vi.mock('@anthropic-ai/sdk', () => createAnthropicModule());

vi.mock('@/lib/supabase-server', () => createSupabaseServerModule());

vi.mock('@/lib/supabase-admin', () => createSupabaseAdminModule());

async function ask(): Promise<string> {
  const { POST } = await importRoute();
  return drainStream(await POST(makeRequest()));
}

function doneEvent(sseText: string): Record<string, unknown> {
  const done = parseSseEvents(sseText).find((event) => event.event === 'done');
  const { data } = done ?? {};
  if (typeof data !== 'object' || data === null) {
    throw new Error(`no done event in stream: ${sseText}`);
  }
  return { ...data };
}

describeFeature(feature, ({ Scenario, BeforeEachScenario }) => {
  BeforeEachScenario(() => {
    resetFrankAskState();
  });

  Scenario(
    'a question about season data is answered from retrieved facts',
    ({ Given, And, When, Then }) => {
      Given('a signed-in Ultimate user with 0 queries this month', () => {
        seedRows(0);
      });

      And('the archive retrieves a fact about Haaland in gameweek 12', () => {
        state.retrievalMode = 'fact';
      });

      When('they ask Frank a question', async () => {
        await ask();
      });

      Then('the retrieved facts are in the prompt sent to the model', () => {
        expect(systemText()).toContain(HAALAND_FACT.text);
      });

      And('the prompt tells the model to answer only from those facts', () => {
        expect(systemText()).toContain('only from the numbered facts above');
      });
    }
  );

  Scenario('the facts Frank cites come back with the answer', ({ Given, And, When, Then }) => {
    let sseText = '';

    Given('a signed-in Ultimate user with 0 queries this month', () => {
      seedRows(0);
    });

    And('the archive retrieves a fact about Haaland in gameweek 12', () => {
      state.retrievalMode = 'fact';
    });

    And('the model cites that fact', () => {
      state.mockAnthropicStream = vi
        .fn()
        .mockReturnValue(makeJsonStream({ advice: 'He blanked.', citations: [HAALAND_FACT.id] }));
    });

    When('they ask Frank a question', async () => {
      sseText = await ask();
    });

    Then('the done event carries the cited fact with its text', () => {
      expect(doneEvent(sseText)['citations']).toEqual([HAALAND_FACT]);
    });
  });

  Scenario('a citation the model invented is dropped', ({ Given, And, When, Then }) => {
    let sseText = '';

    Given('a signed-in Ultimate user with 0 queries this month', () => {
      seedRows(0);
    });

    And('the archive retrieves a fact about Haaland in gameweek 12', () => {
      state.retrievalMode = 'fact';
    });

    And('the model cites a fact id that was never retrieved', () => {
      state.mockAnthropicStream = vi
        .fn()
        .mockReturnValue(
          makeJsonStream({ advice: 'He scored 14.', citations: ['player-gameweek:999:99'] })
        );
    });

    When('they ask Frank a question', async () => {
      sseText = await ask();
    });

    Then('the done event carries no citations', () => {
      expect(doneEvent(sseText)['citations']).toEqual([]);
    });
  });

  Scenario(
    'a question the archive cannot answer tells the model not to guess',
    ({ Given, And, When, Then }) => {
      Given('a signed-in Ultimate user with 0 queries this month', () => {
        seedRows(0);
      });

      And('the archive retrieves nothing', () => {
        state.retrievalMode = 'empty';
      });

      When('they ask Frank a question', async () => {
        await ask();
      });

      Then('the prompt tells the model it has no facts and must not state a figure', () => {
        expect(systemText()).toContain('returned no facts for this question');
        expect(systemText()).toContain('Do not state any historical');
      });

      And('exactly one AI call is made', () => {
        expect(state.mockAnthropicStream).toHaveBeenCalledTimes(1);
      });
    }
  );

  Scenario(
    'retrieval being unavailable does not stop Frank answering',
    ({ Given, And, When, Then }) => {
      let sseText = '';

      Given('a signed-in Ultimate user with 0 queries this month', () => {
        seedRows(0);
      });

      And('the retrieval endpoint is failing', () => {
        state.retrievalMode = 'failing';
      });

      When('they ask Frank a question', async () => {
        sseText = await ask();
      });

      Then('exactly one AI call is made', () => {
        expect(state.mockAnthropicStream).toHaveBeenCalledTimes(1);
      });

      And("the stream contains a done event with Frank's advice", () => {
        expect(doneEvent(sseText)['advice']).toBe('Captain Salah.');
      });
    }
  );

  Scenario(
    'retrieval failing still forbids an unsupported historical figure',
    ({ Given, And, When, Then }) => {
      Given('a signed-in Ultimate user with 0 queries this month', () => {
        seedRows(0);
      });

      And('the retrieval endpoint is failing', () => {
        state.retrievalMode = 'failing';
      });

      When('they ask Frank a question', async () => {
        await ask();
      });

      Then('the prompt tells the model it has no facts and must not state a figure', () => {
        expect(systemText()).toContain('returned no facts for this question');
        expect(systemText()).toContain('Do not state any historical');
      });
    }
  );

  Scenario('retrieval hanging does not stop Frank answering', ({ Given, And, When, Then }) => {
    Given('a signed-in Ultimate user with 0 queries this month', () => {
      seedRows(0);
    });

    And('the retrieval endpoint never responds', () => {
      state.retrievalMode = 'hanging';
    });

    When('they ask Frank a question', async () => {
      await ask();
    });

    Then('exactly one AI call is made', () => {
      expect(state.mockAnthropicStream).toHaveBeenCalledTimes(1);
    });

    And('the prompt tells the model it has no facts and must not state a figure', () => {
      expect(systemText()).toContain('returned no facts for this question');
      expect(systemText()).toContain('Do not state any historical');
    });
  });

  Scenario(
    'the retrieved facts are not cached as part of the reusable prompt',
    ({ Given, And, When, Then }) => {
      Given('a signed-in Ultimate user with 0 queries this month', () => {
        seedRows(0);
      });

      And('the archive retrieves a fact about Haaland in gameweek 12', () => {
        state.retrievalMode = 'fact';
      });

      When('they ask Frank a question', async () => {
        await ask();
      });

      Then('the facts block carries no cache_control', () => {
        const factsBlock = systemBlocks().find((block) => block.text.includes(HAALAND_FACT.text));
        expect(factsBlock).toBeDefined();
        expect(factsBlock?.cache_control).toBeUndefined();
      });
    }
  );
});
