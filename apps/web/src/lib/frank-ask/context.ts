import type Anthropic from '@anthropic-ai/sdk';

import { buildEnrichedContext } from '@simplyfpl/features/frank';
import type { FplEntrySnapshot, FplFixture, FrankWeeklyPayload } from '@simplyfpl/types';

import { API_BASE_URL } from './config';
import type { FrankJsonResponse, RetrievedFact, SlimPricesPayload } from './payloads';
import {
  isFplEntrySnapshot,
  isFrankJsonResponse,
  isRetrievalSearchPayload,
  isSlimPricesPayload,
} from './payloads';

export async function fetchEntrySnapshot(
  fplEntryId: number | null | undefined
): Promise<FplEntrySnapshot | null> {
  if (!fplEntryId) return null;
  try {
    const snapshotRes = await fetch(`${API_BASE_URL}/snapshot/entry/${fplEntryId}`);
    if (!snapshotRes.ok) return null;
    const raw: unknown = await snapshotRes.json();
    return isFplEntrySnapshot(raw) ? raw : null;
  } catch {
    // best-effort
    return null;
  }
}

export async function lookupCachedAnswer(cacheKey: string): Promise<FrankJsonResponse | null> {
  try {
    const cacheRes = await fetch(
      `${API_BASE_URL}/frank/ask-cache?key=${encodeURIComponent(cacheKey)}`
    );
    if (!cacheRes.ok) return null;
    const cached: unknown = await cacheRes.json();
    return isFrankJsonResponse(cached) ? cached : null;
  } catch {
    // best-effort cache lookup
    return null;
  }
}

export function writeCachedAnswer(cacheKey: string, payload: FrankJsonResponse, secret: string) {
  fetch(`${API_BASE_URL}/frank/ask-cache?key=${encodeURIComponent(cacheKey)}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'X-Frank-Cache-Secret': secret,
    },
    body: JSON.stringify(payload),
  }).catch(() => undefined);
}

function isOkResult(
  result: PromiseSettledResult<Response>
): result is PromiseFulfilledResult<Response> {
  return result.status === 'fulfilled' && result.value.ok;
}

async function readWeeklyContext(result: PromiseSettledResult<Response>): Promise<string> {
  if (!isOkResult(result)) return '';
  try {
    const weekly = (await result.value.json()) as FrankWeeklyPayload;
    return JSON.stringify({
      gameweek: weekly.gameweek,
      captainCandidates: weekly.captainCandidates,
      transferTargets: weekly.transferTargets,
      chipNote: weekly.chipNote,
    });
  } catch {
    // best-effort
    return '';
  }
}

async function readFixtures(result: PromiseSettledResult<Response>): Promise<FplFixture[] | null> {
  if (!isOkResult(result)) return null;
  try {
    const raw: unknown = await result.value.json();
    if (Array.isArray(raw)) {
      return raw as FplFixture[];
    }
  } catch {
    // best-effort
  }
  return null;
}

async function readPriceChanges(
  result: PromiseSettledResult<Response>
): Promise<SlimPricesPayload['changes'] | null> {
  if (!isOkResult(result)) return null;
  try {
    const raw: unknown = await result.value.json();
    if (isSlimPricesPayload(raw)) {
      return raw.changes;
    }
  } catch {
    // best-effort
  }
  return null;
}

interface Grounding {
  /** Prompt-ready text: the numbered facts, or the instruction to decline. */
  block: string;
  facts: RetrievedFact[];
}

/**
 * How long Frank waits for the season archive before answering without it.
 *
 * Retrieval is an in-memory lookup on the worker, so a healthy call returns in
 * milliseconds. The cap only matters when the worker hangs: without it the
 * whole ask would wait on an optional input.
 */
const RETRIEVAL_TIMEOUT_MS = 2000;

/**
 * The prompt line when retrieval failed, timed out or returned garbage.
 *
 * Mirrors the worker's own empty-result instruction: still no historical
 * figures from memory, but advice from the live context stays available.
 */
const RETRIEVAL_UNAVAILABLE_INSTRUCTION =
  'The season archive could not be reached for this question, so no facts were retrieved. ' +
  'Do not state any historical statistic, figure or record from memory. If the question ' +
  'asks for one, say plainly that you do not have the data to answer it right now. You may ' +
  'still give advice from the live context above, as advice rather than as data.';

const NO_GROUNDING: Grounding = { block: RETRIEVAL_UNAVAILABLE_INSTRUCTION, facts: [] };

async function readGrounding(result: PromiseSettledResult<Response>): Promise<Grounding> {
  if (!isOkResult(result)) return NO_GROUNDING;
  try {
    const raw: unknown = await result.value.json();
    if (isRetrievalSearchPayload(raw)) {
      return { block: raw.grounding, facts: raw.citations };
    }
  } catch {
    // best-effort: a failed or timed-out body read falls back to the no-evidence instruction
  }
  return NO_GROUNDING;
}

export interface AskContext {
  weeklyContext: string;
  enrichedContext: string;
  grounding: string;
  /** The facts a citation can be checked against once the model answers. */
  retrievedFacts: RetrievedFact[];
}

export async function loadAskContext(
  snapshot: FplEntrySnapshot | null,
  question: string
): Promise<AskContext> {
  const [weeklyRes, fixturesRes, pricesRes, retrievalRes] = await Promise.allSettled([
    fetch(`${API_BASE_URL}/frank/weekly`),
    fetch(`${API_BASE_URL}/fpl/fixtures-slim`),
    fetch(`${API_BASE_URL}/fpl/prices`),
    // The signal also aborts reading the body, so a stalled stream is capped too.
    fetch(`${API_BASE_URL}/retrieval/search?q=${encodeURIComponent(question)}`, {
      signal: AbortSignal.timeout(RETRIEVAL_TIMEOUT_MS),
    }),
  ]);

  const weeklyContext = await readWeeklyContext(weeklyRes);
  const fixtures = await readFixtures(fixturesRes);
  const priceChanges = await readPriceChanges(pricesRes);
  const grounding = await readGrounding(retrievalRes);

  const enrichedContext = buildEnrichedContext({
    snapshot,
    fixtures,
    priceChanges,
    currentGw: snapshot?.gw ?? 0,
  });

  return {
    weeklyContext,
    enrichedContext,
    grounding: grounding.block,
    retrievedFacts: grounding.facts,
  };
}

export function buildSystemParts({
  weeklyContext,
  enrichedContext,
  grounding,
}: AskContext): Anthropic.TextBlockParam[] {
  const contextParts: string[] = [];
  if (weeklyContext) contextParts.push(`Weekly FPL context: ${weeklyContext}`);
  if (enrichedContext) contextParts.push(`User's current team: ${enrichedContext}`);
  const contextText = contextParts.join('\n\n');

  const systemParts: Anthropic.TextBlockParam[] = [
    {
      type: 'text',
      text:
        'You are Frank, a concise data-driven FPL coach answering one user question about ' +
        'their team. Output JSON: { advice, supporting_data: { player_id?, gw? }, ' +
        'follow_up_question?, citations? }. `citations` is an array of the fact ids you used, ' +
        'copied exactly from the retrieved facts. Stay terse: max 200 words.',
    },
  ];

  if (contextText) {
    systemParts.push({
      type: 'text',
      text: contextText,
      cache_control: { type: 'ephemeral' },
    });
  }

  // After the cached block on purpose. The retrieved facts change with every
  // question, so caching them would buy nothing and would move the prompt-cache
  // boundary past the weekly context that does repeat.
  if (grounding) {
    systemParts.push({ type: 'text', text: grounding });
  }

  return systemParts;
}
