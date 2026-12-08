import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect, vi } from 'vitest';

import { handleJsonRpc } from './protocol';
import type { McpTool, ToolResult } from './protocol';
import {
  createSeasonRetrievalTool,
  MAX_MAX_FACTS,
  SEASON_RETRIEVAL_TOOL_DEFINITION,
} from './season-retrieval-tool';

const feature = await loadFeature('./season-retrieval-tool.feature');

const API_BASE_URL = 'https://api.test';

const HAALAND_FACT = {
  id: 'player-gameweek:430:12',
  text: 'Erling Haaland (Haaland), Forward for Man City, scored 2 points in gameweek 12.',
  gameweek: 12,
  playerName: 'Haaland',
  kind: 'player-gameweek',
};

interface Harness {
  tool: McpTool;
  urls: string[];
}

type WorkerMode = 'facts' | 'empty' | 'failing';

function buildHarness(mode: WorkerMode): Harness {
  const urls: string[] = [];
  const fetchJson = vi.fn().mockImplementation((url: string) => {
    urls.push(url);
    if (mode === 'failing') return Promise.reject(new Error('Upstream responded 503'));
    return Promise.resolve({
      season: '2025-26',
      query: 'q',
      confidence: mode === 'facts' ? 'exact' : 'none',
      citations: mode === 'facts' ? [HAALAND_FACT] : [],
      grounding: 'grounding text',
      resolved: { gameweeks: [], playerIds: [], teamIds: [], cohorts: [], intents: [] },
    });
  });
  return { tool: createSeasonRetrievalTool({ apiBaseUrl: API_BASE_URL, fetchJson }), urls };
}

function resultText(result: ToolResult): string {
  return result.content.map((block) => block.text).join('\n');
}

describeFeature(feature, ({ Scenario }) => {
  Scenario(
    "An agent retrieves a player's gameweek and gets citable facts",
    ({ Given, When, Then, And }) => {
      let harness: Harness;
      let result: ToolResult;

      Given('the season retrieval tool pointed at the worker', () => {
        harness = buildHarness('facts');
      });

      When(
        'the agent calls it with "How many points did Haaland score in gameweek 12?"',
        async () => {
          result = await harness.tool.execute({
            question: 'How many points did Haaland score in gameweek 12?',
          });
        }
      );

      Then('the tool result is not an error', () => {
        expect(result.isError).toBeUndefined();
      });

      And('the result carries the fact id "player-gameweek:430:12"', () => {
        expect(resultText(result)).toContain('player-gameweek:430:12');
      });

      And('the result tells the agent to cite the ids it uses', () => {
        expect(resultText(result)).toContain('cite the ids you use');
      });

      And('the result names the only season the archive covers', () => {
        expect(resultText(result)).toContain('from the 2025-26 season');
        expect(resultText(result)).toContain('does not hold the current season');
      });
    }
  );

  Scenario(
    'An empty archive result is labelled as unavailable, not zero',
    ({ Given, And, When, Then }) => {
      let harness: Harness;
      let result: ToolResult;

      Given('the season retrieval tool pointed at the worker', () => {
        harness = buildHarness('empty');
      });

      And('the worker finds no facts', () => {
        expect(harness.urls).toHaveLength(0);
      });

      When('the agent calls it with "What is the capital of Mongolia?"', async () => {
        result = await harness.tool.execute({ question: 'What is the capital of Mongolia?' });
      });

      Then('the tool result is not an error', () => {
        expect(result.isError).toBeUndefined();
      });

      And('the fact count is 0', () => {
        expect(resultText(result)).toContain('"factCount": 0');
      });

      And('the result tells the agent not to state a figure', () => {
        expect(resultText(result)).toContain('Do not state a figure');
      });
    }
  );

  Scenario(
    'The requested number of facts is passed upstream and capped',
    ({ Given, When, Then }) => {
      let harness: Harness;

      Given('the season retrieval tool pointed at the worker', () => {
        harness = buildHarness('facts');
      });

      When('the agent calls it asking for 500 facts', async () => {
        await harness.tool.execute({ question: 'Haaland in gameweek 12', maxFacts: 500 });
      });

      Then('the worker is asked for 20 facts', () => {
        expect(harness.urls[0]).toContain(`limit=${MAX_MAX_FACTS}`);
      });
    }
  );

  Scenario(
    'A question that is too short is rejected without calling the worker',
    ({ Given, When, Then, And }) => {
      let harness: Harness;
      let result: ToolResult;

      Given('the season retrieval tool pointed at the worker', () => {
        harness = buildHarness('facts');
      });

      When('the agent calls it with ""', async () => {
        result = await harness.tool.execute({ question: '' });
      });

      Then('the tool result is an error', () => {
        expect(result.isError).toBe(true);
      });

      And('the worker is never called', () => {
        expect(harness.urls).toHaveLength(0);
      });
    }
  );

  Scenario('An unreachable worker surfaces as a tool error', ({ Given, And, When, Then }) => {
    let harness: Harness;
    let result: ToolResult;

    Given('the season retrieval tool pointed at the worker', () => {
      harness = buildHarness('failing');
    });

    And('the worker is failing', () => {
      expect(harness.urls).toHaveLength(0);
    });

    When(
      'the agent calls it with "How many points did Haaland score in gameweek 12?"',
      async () => {
        result = await harness.tool.execute({
          question: 'How many points did Haaland score in gameweek 12?',
        });
      }
    );

    Then('the tool result is an error', () => {
      expect(result.isError).toBe(true);
    });
  });

  Scenario(
    'The tool is advertised to agents alongside the live-rank tool',
    ({ Given, When, Then, And }) => {
      let harness: Harness;
      let names: string[] = [];
      let required: string[] = [];

      Given('the season retrieval tool pointed at the worker', () => {
        harness = buildHarness('facts');
      });

      When('the agent lists the available tools', async () => {
        const response = await handleJsonRpc(
          { jsonrpc: '2.0', id: 1, method: 'tools/list' },
          { serverName: 'test', serverVersion: '1.0.0', tools: [harness.tool] }
        );
        const tools = response !== null && 'result' in response ? response.result['tools'] : null;
        if (!Array.isArray(tools)) throw new Error('tools/list did not return an array');
        names = tools.flatMap((tool: unknown) => {
          const name = typeof tool === 'object' && tool !== null ? Reflect.get(tool, 'name') : null;
          return typeof name === 'string' ? [name] : [];
        });
        required = [...SEASON_RETRIEVAL_TOOL_DEFINITION.inputSchema.required];
      });

      Then('"search_season_data" is one of them', () => {
        expect(names).toContain('search_season_data');
      });

      And('its schema requires a question', () => {
        expect(required).toEqual(['question']);
      });
    }
  );
});
