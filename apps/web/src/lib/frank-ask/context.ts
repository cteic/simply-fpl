import type Anthropic from '@anthropic-ai/sdk';

import { buildEnrichedContext } from '@simplyfpl/features/frank';
import type { FplEntrySnapshot, FplFixture, FrankWeeklyPayload } from '@simplyfpl/types';

import { API_BASE_URL } from './config';
import type { FrankJsonResponse, SlimPricesPayload } from './payloads';
import { isFplEntrySnapshot, isFrankJsonResponse, isSlimPricesPayload } from './payloads';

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

export interface AskContext {
  weeklyContext: string;
  enrichedContext: string;
}

export async function loadAskContext(snapshot: FplEntrySnapshot | null): Promise<AskContext> {
  const [weeklyRes, fixturesRes, pricesRes] = await Promise.allSettled([
    fetch(`${API_BASE_URL}/frank/weekly`),
    fetch(`${API_BASE_URL}/fpl/fixtures-slim`),
    fetch(`${API_BASE_URL}/fpl/prices`),
  ]);

  const weeklyContext = await readWeeklyContext(weeklyRes);
  const fixtures = await readFixtures(fixturesRes);
  const priceChanges = await readPriceChanges(pricesRes);

  const enrichedContext = buildEnrichedContext({
    snapshot,
    fixtures,
    priceChanges,
    currentGw: snapshot?.gw ?? 0,
  });

  return { weeklyContext, enrichedContext };
}

export function buildSystemParts({
  weeklyContext,
  enrichedContext,
}: AskContext): Anthropic.TextBlockParam[] {
  const contextParts: string[] = [];
  if (weeklyContext) contextParts.push(`Weekly FPL context: ${weeklyContext}`);
  if (enrichedContext) contextParts.push(`User's current team: ${enrichedContext}`);
  const contextText = contextParts.join('\n\n');

  const systemParts: Anthropic.TextBlockParam[] = [
    {
      type: 'text',
      text: 'You are Frank, a concise data-driven FPL coach answering one user question about their team. Output JSON: { advice, supporting_data: { player_id?, gw? }, follow_up_question? }. Stay terse — max 200 words.',
    },
  ];

  if (contextText) {
    systemParts.push({
      type: 'text',
      text: contextText,
      cache_control: { type: 'ephemeral' },
    });
  }
  return systemParts;
}
