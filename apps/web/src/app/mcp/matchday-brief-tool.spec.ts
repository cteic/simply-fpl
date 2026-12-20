import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { POST } from './route';

const feature = await loadFeature('./matchday-brief-tool.feature');

const FETCH = vi.fn(() => {
  throw new Error('The fictional tool must not fetch');
});

beforeEach(() => {
  FETCH.mockClear();
  vi.stubGlobal('fetch', FETCH);
});
afterEach(() => vi.unstubAllGlobals());

async function postRpc(method: string, params?: Record<string, unknown>): Promise<unknown> {
  const request = new Request('https://simplyfpl.test/mcp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  const response = await POST(request);
  expect(response.status).toBe(200);
  return response.json();
}

function readField(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null ? Reflect.get(value, key) : undefined;
}

async function callBrief(args: Record<string, unknown>): Promise<unknown> {
  const body = await postRpc('tools/call', { name: 'get_matchday_brief', arguments: args });
  return readField(body, 'result');
}

function readBrief(result: unknown): unknown {
  expect(readField(result, 'isError')).toBe(false);
  const content = readField(result, 'content');
  const text = Array.isArray(content) ? readField(content[0], 'text') : undefined;
  if (typeof text !== 'string') throw new Error('Expected a matchday brief as MCP text');
  return JSON.parse(text);
}

describeFeature(feature, ({ Scenario }) => {
  Scenario(
    'An agent explains why captaincy flipped a demo league gap',
    ({ Given, When, Then, And }) => {
      let args: Record<string, unknown>;
      let brief: unknown;

      Given('a fictional captaincy swing with no account details', () => {
        args = { demoScenario: 'captain-swing' };
      });
      When('the agent calls the matchday brief tool via the MCP route', async () => {
        brief = readBrief(await callBrief(args));
      });
      Then('the brief shows a three-point deficit turning into a one-point lead', () => {
        expect(brief).toMatchObject({
          demoScenario: 'captain-swing',
          source: { kind: 'synthetic', fixture: 'matchday-demo-v1', revision: 1 },
          phase: 'simulated-live',
          status: 'provisional',
          previousAsOf: '2099-12-26T15:21:00Z',
          asOf: '2099-12-26T15:22:00Z',
          team: { previousPoints: 28, currentPoints: 36, playerMultiplier: 2, change: 8 },
          rival: { previousPoints: 31, currentPoints: 35, playerMultiplier: 1, change: 4 },
          gap: { previous: -3, current: 1, swing: 4 },
          contributingPlayer: { name: 'Demo Forward A', basePointChange: 4 },
          event: 'goal-credited',
          explanation: expect.stringContaining('captained the scorer'),
          nextCheck: expect.stringContaining('simulated revision'),
          caveats: expect.arrayContaining([expect.stringContaining('fictional')]),
        });
      });
      And('the tool does not contact a live service', () => {
        expect(FETCH).not.toHaveBeenCalled();
      });
    }
  );
});

describe('matchday brief MCP route', () => {
  it('advertises the fictional-only schema and preserves the existing tools', async () => {
    const body = await postRpc('tools/list');
    expect(readField(readField(body, 'result'), 'tools')).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'get_live_rank' }),
        expect.objectContaining({ name: 'search_season_data' }),
        expect.objectContaining({
          name: 'get_matchday_brief',
          inputSchema: {
            type: 'object',
            properties: {
              demoScenario: {
                type: 'string',
                enum: ['captain-swing', 'goal-correction'],
                description: expect.any(String),
              },
            },
            required: ['demoScenario'],
            additionalProperties: false,
          },
        }),
      ])
    );
    expect(FETCH).not.toHaveBeenCalled();
  });

  it('returns a consistent, deterministic revision when the fictional goal is removed', async () => {
    const args = { demoScenario: 'goal-correction' };
    const first = await callBrief(args);
    expect(await callBrief(args)).toEqual(first);
    expect(readBrief(first)).toMatchObject({
      source: { kind: 'synthetic', fixture: 'matchday-demo-v1', revision: 2 },
      previousAsOf: '2099-12-26T15:22:00Z',
      asOf: '2099-12-26T15:24:00Z',
      team: { previousPoints: 36, currentPoints: 28, change: -8 },
      rival: { previousPoints: 35, currentPoints: 31, change: -4 },
      gap: { previous: 1, current: -3, swing: -4 },
      contributingPlayer: { basePointChange: -4 },
      event: 'goal-removed',
    });
    expect(FETCH).not.toHaveBeenCalled();
  });

  it.each([
    { args: {} },
    { args: { demoScenario: 'live' } },
    { args: { demoScenario: 42 } },
    { args: { demoScenario: 'toString' } },
    { args: { demoScenario: 'captain-swing', entryId: 123 } },
  ])('rejects invalid arguments ($args) without fetching', async ({ args }) => {
    expect(await callBrief(args)).toMatchObject({
      isError: true,
      content: [{ type: 'text', text: expect.stringContaining('No account ID') }],
    });
    expect(FETCH).not.toHaveBeenCalled();
  });
});
