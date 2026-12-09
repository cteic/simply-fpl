import {
  buildGroundingBlock,
  getSeasonRetriever,
  toCitations,
} from '@simplyfpl/fpl-client/retrieval';
import type { Citation, RetrievalConfidence } from '@simplyfpl/fpl-client/retrieval';

/**
 * Serves retrieval over the archived season.
 *
 * The worker owns this because every other FPL read in the product goes through
 * the worker, and because keeping the 856 KB index out of the Next.js bundle
 * keeps it off the client entirely.
 *
 * The retriever is built on first call and held for the isolate's life: its
 * constructor walks ~11,400 rows, which is cheap once and wasteful per
 * request.
 */

const MIN_QUERY_LENGTH = 2;
const MAX_QUERY_LENGTH = 500;
export const DEFAULT_LIMIT = 8;
export const MAX_LIMIT = 20;

export interface RetrievalSearchBody {
  season: string;
  query: string;
  confidence: RetrievalConfidence;
  /** The facts, each carrying the chunk id a user-facing citation quotes. */
  citations: Citation[];
  /** Prompt-ready text: the numbered facts, or the refusal instruction. */
  grounding: string;
  /** Statistics and cohorts the question named that the archive does not hold. */
  unavailable: readonly string[];
  resolved: {
    gameweeks: readonly number[];
    playerIds: readonly number[];
    teamIds: readonly number[];
    cohorts: readonly string[];
    intents: readonly string[];
  };
}

interface RetrievalErrorBody {
  error: string;
}

export interface RetrievalResponse {
  status: number;
  body: RetrievalSearchBody | RetrievalErrorBody;
}

export function parseLimit(raw: string | null): number {
  if (raw === null) return DEFAULT_LIMIT;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) return DEFAULT_LIMIT;
  return Math.min(value, MAX_LIMIT);
}

export function handleRetrievalSearch(
  query: string | null,
  limitRaw: string | null
): RetrievalResponse {
  const trimmed = (query ?? '').trim();
  if (trimmed.length < MIN_QUERY_LENGTH) {
    return { status: 400, body: { error: 'q is required' } };
  }

  const retriever = getSeasonRetriever();
  const result = retriever.searchSync(trimmed.slice(0, MAX_QUERY_LENGTH), parseLimit(limitRaw));

  return {
    status: 200,
    body: {
      season: retriever.season,
      query: trimmed.slice(0, MAX_QUERY_LENGTH),
      confidence: result.confidence,
      citations: toCitations(result.chunks),
      grounding: buildGroundingBlock(result, retriever.season),
      unavailable: [...result.resolved.unsupportedStats, ...result.resolved.unavailableCohorts],
      resolved: {
        gameweeks: result.resolved.gameweeks,
        playerIds: result.resolved.playerIds,
        teamIds: result.resolved.teamIds,
        cohorts: result.resolved.cohorts,
        intents: result.resolved.intents,
      },
    },
  };
}

export interface RetrievalStatsBody {
  season: string;
  players: number;
  performances: number;
  lexicalChunks: number;
}

/** Surfaced on /status so a stale or missing index is visible. */
export function retrievalStats(): RetrievalStatsBody {
  const retriever = getSeasonRetriever();
  return { season: retriever.season, ...retriever.stats };
}
