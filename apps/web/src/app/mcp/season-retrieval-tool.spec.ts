import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect, vi } from 'vitest';

import type { McpTool, ToolResult } from './protocol';
import { POST } from './route';
import { createSeasonRetrievalTool } from './season-retrieval-tool';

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

function toolName(tool: unknown): string | null {
  const name: unknown =
    typeof tool === 'object' && tool !== null ? Reflect.get(tool, 'name') : null;
  return typeof name === 'string' ? name : null;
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

      And('the result tells the agent not to answer for any other season', () => {
        expect(resultText(result)).toContain('any season other than 2025-26');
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
        const requested = new URL(harness.urls[0] ?? '').searchParams.get('limit');
        expect(requested).toBe('20');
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
      let tools: unknown[] = [];

      Given('the season retrieval tool pointed at the worker', () => {
        // The production route builds its own tools; nothing to stub for tools/list.
      });

      When('the agent lists the available tools', async () => {
        const response = await POST(
          new Request('https://simplyfpl.test/mcp', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
          })
        );
        const body: unknown = await response.json();
        const result: unknown =
          typeof body === 'object' && body !== null ? Reflect.get(body, 'result') : null;
        const listed: unknown =
          typeof result === 'object' && result !== null ? Reflect.get(result, 'tools') : null;
        if (!Array.isArray(listed)) throw new Error('tools/list did not return an array');
        tools = listed;
      });

      Then('"search_season_data" is one of them', () => {
        const names = tools.map(toolName);
        expect(names).toContain('search_season_data');
        expect(names).toContain('get_live_rank');
      });

      And('its schema requires a question', () => {
        const tool = tools.find((candidate) => toolName(candidate) === 'search_season_data');
        const schema: unknown =
          typeof tool === 'object' && tool !== null ? Reflect.get(tool, 'inputSchema') : null;
        const required: unknown =
          typeof schema === 'object' && schema !== null ? Reflect.get(schema, 'required') : null;
        expect(required).toEqual(['question']);
      });
    }
  );
});
