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
}

export function isFrankJsonResponse(value: unknown): value is FrankJsonResponse {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as FrankJsonResponse).advice === 'string'
  );
}

export function parseFrankJson(raw: string): FrankJsonResponse | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (isFrankJsonResponse(parsed)) {
      return parsed;
    }
    return null;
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
