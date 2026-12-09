import { Bm25Index } from './bm25';
import { PlayerNameResolver, TeamNameResolver } from './entity-resolvers';
import { parseQuestion } from './parse-question';
import { SeasonIndex } from './season-index';
import type { Candidate } from './select-keyed';
import { selectKeyedChunks } from './select-keyed';
import type {
  RetrievalChunk,
  RetrievalConfidence,
  RetrievalResult,
  Retriever,
  ScoredChunk,
  SeasonRetrievalIndex,
} from './types';

/**
 * Hybrid retrieval over the season archive.
 *
 * Two stages. First the question's resolved slots select chunks by key (see
 * ./select-keyed), which is what makes an answer about gameweek 12 come from
 * gameweek 12. Then BM25 fills any remaining slots from the summary-level
 * chunks. A question that resolves no key and matches no text returns `none`,
 * and the caller is expected to decline rather than let the model invent a
 * figure.
 */

const DEFAULT_RETRIEVAL_LIMIT = 8;

/** Below this, a lexical-only hit is treated as no real match. */
const MIN_LEXICAL_SCORE = 1.5;

function pushUnique(into: Map<string, Candidate>, candidate: Candidate): void {
  const existing = into.get(candidate.chunk.id);
  if (existing === undefined || candidate.score > existing.score) {
    into.set(candidate.chunk.id, candidate);
  }
}

/**
 * Nothing retrieved is `none`; a keyed hit is `exact`; text-only overlap is
 * `partial`, which the caller should treat as weaker evidence.
 */
function gradeConfidence(returned: number, hasKeyedHit: boolean): RetrievalConfidence {
  if (returned === 0) return 'none';
  return hasKeyedHit ? 'exact' : 'partial';
}

export interface SeasonRetrieverOptions {
  /** Swap in for tests; defaults to the index's own summary-level corpus. */
  lexicalCorpus?: readonly RetrievalChunk[];
}

/**
 * The retriever Frank and the MCP tool both use.
 *
 * Construction walks the whole index to build its lookups, so build it once
 * per process and reuse it.
 */
export class SeasonRetriever implements Retriever {
  private readonly index: SeasonIndex;
  private readonly players: PlayerNameResolver;
  private readonly teams: TeamNameResolver;
  private readonly lexical: Bm25Index;

  constructor(artifact: SeasonRetrievalIndex, options: SeasonRetrieverOptions = {}) {
    this.index = new SeasonIndex(artifact);
    this.players = new PlayerNameResolver(this.index);
    this.teams = new TeamNameResolver(this.index);
    this.lexical = new Bm25Index(options.lexicalCorpus ?? this.index.lexicalCorpus());
  }

  get season(): string {
    return this.index.season;
  }

  get stats(): { players: number; performances: number; lexicalChunks: number } {
    return {
      players: this.index.playerCount,
      performances: this.index.performanceCount,
      lexicalChunks: this.lexical.size,
    };
  }

  private addLexical(question: string, limit: number, into: Map<string, Candidate>): void {
    for (const hit of this.lexical.search(question, limit)) {
      if (hit.score < MIN_LEXICAL_SCORE) continue;
      pushUnique(into, {
        chunk: hit.chunk,
        score: hit.score,
        matchedOn: `text: ${hit.matchedTerms.join(', ')}`,
      });
    }
  }

  searchSync(question: string, limit = DEFAULT_RETRIEVAL_LIMIT): RetrievalResult {
    const resolved = parseQuestion(question, { players: this.players, teams: this.teams });

    // A question about a gameweek the archive does not hold gets nothing, not
    // the season summary. Answering "gameweek 45" with season totals reads as
    // an answer to the question that was asked.
    if (resolved.requestedGameweeks.length > 0 && resolved.gameweeks.length === 0) {
      return { chunks: [], confidence: 'none', resolved };
    }

    // Same for a cohort the archive does not hold. Answering about the
    // legendary cohort with the top 10k's mean would be a different figure
    // presented as the one asked for.
    if (resolved.unavailableCohorts.length > 0 && resolved.cohorts.length === 0) {
      return { chunks: [], confidence: 'none', resolved };
    }

    // A question that asks only for a statistic the index does not hold gets
    // nothing. A row for the named player and gameweek would come back as an
    // exact match while holding none of the figure asked for. A question that
    // also asks for something the index holds, such as points, keeps its rows.
    if (resolved.unsupportedStats.length > 0 && resolved.intents.length === 0) {
      return { chunks: [], confidence: 'none', resolved };
    }

    const candidates = new Map<string, Candidate>();
    const hasKeyedHit = selectKeyedChunks(this.index, resolved, (candidate) =>
      pushUnique(candidates, candidate)
    );

    if (candidates.size < limit) {
      this.addLexical(question, limit, candidates);
    }

    const chunks: ScoredChunk[] = [...candidates.values()]
      .sort((a, b) => b.score - a.score || a.chunk.id.localeCompare(b.chunk.id))
      .slice(0, limit)
      .map((candidate) => ({
        chunk: candidate.chunk,
        score: candidate.score,
        matchedOn: candidate.matchedOn,
      }));

    return { chunks, confidence: gradeConfidence(chunks.length, hasKeyedHit), resolved };
  }

  search(question: string, limit = DEFAULT_RETRIEVAL_LIMIT): Promise<RetrievalResult> {
    return Promise.resolve(this.searchSync(question, limit));
  }
}
