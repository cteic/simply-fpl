import type { NextRequest } from 'next/server';

import type { Mock } from 'vitest';
import { vi } from 'vitest';

export const FAKE_USER_ID = 'user-frank-1';

export interface FrankRow {
  id: string;
  user_id: string;
  question: string;
  response?: unknown;
  model?: string;
  tokens_in?: number;
  tokens_out?: number;
}

export type AnyMock = Mock<(...args: unknown[]) => unknown>;

export interface FrankAskState {
  frankRows: FrankRow[];
  nextRowId: number;
  mockAnthropicStream: AnyMock;
  isCacheHit: boolean;
  budgetReserved: number;
  isBudgetUnavailable: boolean;
  profileTier: 'free' | 'pro' | 'ultimate';
  /** How the worker's /retrieval/search behaves for the scenario under test. */
  retrievalMode: 'fact' | 'empty' | 'failing' | 'hanging';
}

export const state: FrankAskState = {
  frankRows: [],
  nextRowId: 1,
  mockAnthropicStream: vi.fn(),
  isCacheHit: false,
  budgetReserved: 0,
  isBudgetUnavailable: false,
  profileTier: 'ultimate',
  retrievalMode: 'empty',
};

export const HAALAND_FACT = {
  id: 'player-gameweek:430:12',
  text: 'Erling Haaland (Haaland), Forward for Man City, scored 2 points in gameweek 12.',
};

const GROUNDED_PROMPT =
  `Retrieved facts from the archived FPL season data:\n[1] (${HAALAND_FACT.id}) ${HAALAND_FACT.text}\n\n` +
  'Answer any question about past season data only from the numbered facts above';

const NO_FACTS_PROMPT =
  'The season archive returned no facts for this question. Do not state any historical ' +
  'statistic, figure or record from memory.';

export class MockMessageStream implements AsyncIterable<unknown> {
  constructor(
    private readonly chunks: string[],
    private readonly usage = { input_tokens: 10, output_tokens: 20 }
  ) {}

  async *[Symbol.asyncIterator]() {
    for (const text of this.chunks) {
      yield { type: 'content_block_delta', delta: { type: 'text_delta', text } };
    }
  }

  async finalMessage() {
    const text = this.chunks.join('');
    return {
      content: [{ type: 'text', text }],
      usage: this.usage,
    };
  }
}

export function createAnthropicModule() {
  class MockAnthropic {
    messages = {
      stream: (...args: unknown[]) => state.mockAnthropicStream(...args),
    };
  }
  return { default: MockAnthropic };
}

export function createSupabaseServerModule() {
  return {
    getSupabaseServerClient: () =>
      Promise.resolve({
        auth: {
          getUser: () => Promise.resolve({ data: { user: { id: FAKE_USER_ID } } }),
        },
        from: (_table: string) => ({
          select: (_cols: string) => ({
            eq: (_col: string, _val: string) => ({
              maybeSingle: () =>
                Promise.resolve({
                  data: { tier: state.profileTier, fpl_entry_id: null },
                  error: null,
                }),
            }),
          }),
        }),
      }),
  };
}

export function createSupabaseAdminModule() {
  return {
    getSupabaseAdminClient: () => ({
      // Stands in for the two budget functions with the same semantics: reserve
      // adds only when the result stays within the cap.
      rpc: (fn: string, args: { p_tokens?: number; p_cap?: number; p_delta?: number }) => {
        if (state.isBudgetUnavailable)
          return Promise.resolve({ data: null, error: { code: 'PGRST202' } });
        if (fn === 'frank_reserve_tokens') {
          const tokens = args.p_tokens ?? 0;
          if (state.budgetReserved + tokens > (args.p_cap ?? 0)) {
            return Promise.resolve({ data: false, error: null });
          }
          state.budgetReserved += tokens;
          return Promise.resolve({ data: true, error: null });
        }
        state.budgetReserved = Math.max(0, state.budgetReserved + (args.p_delta ?? 0));
        return Promise.resolve({ data: null, error: null });
      },
      from: (_table: string) => ({
        select: (_cols: string, _opts?: { count: string; head: boolean }) => ({
          eq: (_col: string, userId: string) => ({
            gte: (_dateCol: string, _iso: string) =>
              Promise.resolve({
                count: state.frankRows.filter((row) => row.user_id === userId).length,
                error: null,
              }),
          }),
        }),
        insert: (row: { user_id: string; question: string }) => ({
          select: (_cols: string) => ({
            single: () => {
              const created: FrankRow = { id: `row-${state.nextRowId++}`, ...row };
              state.frankRows.push(created);
              return Promise.resolve({ data: { id: created.id }, error: null });
            },
          }),
        }),
        update: (data: Partial<FrankRow>) => ({
          eq: (_col: string, id: string) => {
            const row = state.frankRows.find((candidate) => candidate.id === id);
            if (row) Object.assign(row, data);
            return Promise.resolve({ error: null });
          },
        }),
        delete: () => ({
          eq: (_col: string, id: string) => {
            state.frankRows = state.frankRows.filter((candidate) => candidate.id !== id);
            return Promise.resolve({ error: null });
          },
        }),
      }),
    }),
  };
}

function makeStreamChunks(json: string): string[] {
  return [json];
}

function makeDefaultStream() {
  return new MockMessageStream(makeStreamChunks(JSON.stringify({ advice: 'Captain Salah.' })));
}

export function resetFrankAskState() {
  state.frankRows = [];
  state.nextRowId = 1;
  state.isCacheHit = false;
  state.budgetReserved = 0;
  state.isBudgetUnavailable = false;
  state.profileTier = 'ultimate';
  state.retrievalMode = 'empty';
  vi.stubEnv('FEATURE_FRANK_FREE_TIER', '');
  vi.stubEnv('FRANK_DAILY_SPEND_CAP_TOKENS', '');
  state.mockAnthropicStream = vi.fn().mockReturnValue(makeDefaultStream());
  vi.stubEnv('FEATURE_FRANK_ONDEMAND', 'true');
  vi.stubEnv('ANTHROPIC_API_KEY', 'test-key');
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation((url: string, init?: unknown) => {
      if (url.includes('/frank/ask-cache')) {
        if (state.isCacheHit) {
          return Promise.resolve(
            new Response(JSON.stringify({ advice: 'Cached advice.', follow_up_question: null }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            })
          );
        }
        return Promise.resolve(new Response('not found', { status: 404 }));
      }
      if (url.includes('/retrieval/search')) {
        if (state.retrievalMode === 'failing') {
          return Promise.reject(new Error('retrieval down'));
        }
        if (state.retrievalMode === 'hanging') {
          // Settles only when the route's own deadline aborts the request.
          return new Promise((_resolve, reject) => {
            const signal: AbortSignal | undefined =
              typeof init === 'object' && init !== null ? Reflect.get(init, 'signal') : undefined;
            signal?.addEventListener('abort', () => reject(new Error('aborted')));
          });
        }
        const citations = state.retrievalMode === 'fact' ? [HAALAND_FACT] : [];
        return Promise.resolve(
          new Response(
            JSON.stringify({
              season: '2025-26',
              query: 'q',
              confidence: state.retrievalMode === 'fact' ? 'exact' : 'none',
              citations,
              grounding: state.retrievalMode === 'fact' ? GROUNDED_PROMPT : NO_FACTS_PROMPT,
              resolved: {
                gameweeks: [],
                playerIds: [],
                teamIds: [],
                cohorts: [],
                intents: [],
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        );
      }
      return Promise.resolve(new Response('', { status: 404 }));
    })
  );
}

export function makeRequest(question = 'Who should I captain?') {
  return {
    json: () => Promise.resolve({ question }),
  } as unknown as NextRequest;
}

export function seedRows(count: number) {
  for (let i = 0; i < count; i++) {
    state.frankRows.push({ id: `seed-${i}`, user_id: FAKE_USER_ID, question: 'seeded' });
  }
}

export async function importRoute() {
  vi.resetModules();
  return import('../route');
}

export async function drainStream(response: Response): Promise<string> {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let result = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    result += decoder.decode(value);
  }
  return result;
}

export function parseSseEvents(raw: string): { event: string; data: unknown }[] {
  const events: { event: string; data: unknown }[] = [];
  for (const block of raw.split('\n\n')) {
    let eventName = '';
    let dataStr = '';
    for (const line of block.split('\n')) {
      if (line.startsWith('event: ')) eventName = line.slice(7).trim();
      else if (line.startsWith('data: ')) dataStr = line.slice(6);
    }
    if (eventName && dataStr) {
      try {
        events.push({ event: eventName, data: JSON.parse(dataStr) as unknown });
      } catch {
        // ignore
      }
    }
  }
  return events;
}

export interface SystemBlock {
  type: 'text';
  text: string;
  cache_control?: { type: string };
}

function isSystemBlock(value: unknown): value is SystemBlock {
  return (
    typeof value === 'object' && value !== null && typeof Reflect.get(value, 'text') === 'string'
  );
}

/** The system blocks handed to the model on the most recent call. */
export function systemBlocks(): SystemBlock[] {
  const call = state.mockAnthropicStream.mock.calls.at(-1);
  const args = call?.[0];
  if (typeof args !== 'object' || args === null || !('system' in args)) return [];
  const { system } = args;
  if (!Array.isArray(system)) return [];
  return system.filter(isSystemBlock);
}

export function systemText(): string {
  return systemBlocks()
    .map((block) => block.text)
    .join('\n');
}

export function makeJsonStream(payload: unknown): MockMessageStream {
  return new MockMessageStream([JSON.stringify(payload)]);
}
