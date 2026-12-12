import type { FplEntrySnapshot } from '@simplyfpl/types';

export interface AskBody {
  question: string;
}

export function isAskBody(value: unknown): value is AskBody {
  return (
    typeof value === 'object' && value !== null && typeof (value as AskBody).question === 'string'
  );
}

export interface FrankJsonResponse {
  advice: string;
  supporting_data?: { player_id?: number; gw?: number };
  follow_up_question?: string;
  /** The retrieved facts the answer drew on, after they have been verified. */
  citations?: RetrievedFact[];
}

/** One retrieved fact, as the worker's /retrieval/search returns it. */
export interface RetrievedFact {
  id: string;
  text: string;
}

export interface RetrievalSearchPayload {
  confidence: string;
  citations: RetrievedFact[];
  grounding: string;
}

function isRetrievedFact(value: unknown): value is RetrievedFact {
  if (typeof value !== 'object' || value === null) return false;
  return (
    typeof Reflect.get(value, 'id') === 'string' && typeof Reflect.get(value, 'text') === 'string'
  );
}

export function isRetrievalSearchPayload(value: unknown): value is RetrievalSearchPayload {
  if (typeof value !== 'object' || value === null) return false;
  if (typeof Reflect.get(value, 'grounding') !== 'string') return false;
  const citations: unknown = Reflect.get(value, 'citations');
  return Array.isArray(citations) && citations.every(isRetrievedFact);
}

/**
 * Keep only the citations the model named AND retrieval actually returned.
 *
 * The model is asked to copy fact ids back, and an id it invents must not reach
 * a user as a source. Matching against the retrieved set is what makes a
 * citation mean "this came from here" rather than "the model said so".
 */
export function resolveCitations(
  raw: unknown,
  retrieved: readonly RetrievedFact[]
): RetrievedFact[] {
  if (!Array.isArray(raw) || retrieved.length === 0) return [];
  const byId = new Map(retrieved.map((fact) => [fact.id, fact]));
  const cited: RetrievedFact[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'string') continue;
    const fact = byId.get(entry);
    if (fact !== undefined && !cited.some((existing) => existing.id === fact.id)) {
      cited.push(fact);
    }
  }
  return cited;
}

export function isFrankJsonResponse(value: unknown): value is FrankJsonResponse {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as FrankJsonResponse).advice === 'string'
  );
}

export interface ParsedFrankAnswer {
  answer: FrankJsonResponse;
  /** Whatever the model put in `citations`, before it has been checked. */
  rawCitations: unknown;
}

/**
 * Parse the model's JSON answer.
 *
 * `citations` is split out rather than kept on the answer, so an unverified id
 * cannot reach the cache, the stored row or a user. `resolveCitations` is what
 * puts the checked ones back.
 */
export function parseFrankJson(raw: string): ParsedFrankAnswer | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!isFrankJsonResponse(parsed)) return null;
    const answer: FrankJsonResponse = { advice: parsed.advice };
    if (parsed.follow_up_question !== undefined) {
      answer.follow_up_question = parsed.follow_up_question;
    }
    if (parsed.supporting_data !== undefined) {
      answer.supporting_data = parsed.supporting_data;
    }
    return { answer, rawCitations: Reflect.get(parsed, 'citations') };
  } catch {
    return null;
  }
}

export function isFplEntrySnapshot(value: unknown): value is FplEntrySnapshot {
  return (
    typeof value === 'object' &&
    value !== null &&
    'gw' in value &&
    typeof (value as FplEntrySnapshot).gw === 'number'
  );
}

export interface SlimPricesPayload {
  changes: { id: number; web_name: string; direction: 'rise' | 'fall'; probability: number }[];
}

export function isSlimPricesPayload(value: unknown): value is SlimPricesPayload {
  return (
    typeof value === 'object' &&
    value !== null &&
    Array.isArray((value as SlimPricesPayload).changes)
  );
}
