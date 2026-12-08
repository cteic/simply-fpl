import { Bm25Index } from './bm25';
import { parseQuestion, PlayerNameResolver, TeamNameResolver } from './parse-question';
import { SeasonIndex } from './season-index';
import type {
  ResolvedQuery,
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
 * Two stages. First the question's resolved slots select chunks by key, which
 * is what makes an answer about gameweek 12 come from gameweek 12. Then BM25
 * fills any remaining slots from the summary-level chunks. A question that
 * resolves no key and matches no text returns `none`, and the caller is
 * expected to decline rather than let the model invent a figure.
 */

export const DEFAULT_RETRIEVAL_LIMIT = 8;

/** Scores are relative weights for ordering, not probabilities. */
const SCORE_EXACT_PLAYER_GAMEWEEK = 100;
const SCORE_TOP_SCORERS = 90;
const SCORE_COHORT = 85;
const SCORE_GAMEWEEK_SUMMARY = 80;
const SCORE_PLAYER_SEASON = 70;
const SCORE_FIXTURE = 60;
/** Both clubs named plus a gameweek: there is exactly one fixture that fits. */
const SCORE_FIXTURE_BOTH_CLUBS = 95;

/** Below this, a lexical-only hit is treated as no real match. */
export const MIN_LEXICAL_SCORE = 1.5;

const MAX_FIXTURES_PER_QUERY = 10;

interface Candidate {
  chunk: RetrievalChunk;
  score: number;
  matchedOn: string;
}

function pushUnique(into: Map<string, Candidate>, candidate: Candidate): void {
  const existing = into.get(candidate.chunk.id);
  if (existing === undefined || candidate.score > existing.score) {
    into.set(candidate.chunk.id, candidate);
  }
}

/**
 * Select chunks the resolved slots name directly.
 *
 * Returns whether any selection was a keyed hit, which is what separates
 * `exact` from `partial` confidence.
 */
function selectKeyed(
  index: SeasonIndex,
  resolved: ResolvedQuery,
  into: Map<string, Candidate>
): boolean {
  let keyed = false;
  const gameweeks = resolved.gameweeks;
  const wantsTopScorers = resolved.intents.includes('gameweek-top-scorers');
  const wantsCohort = resolved.intents.includes('cohort-average') || resolved.cohorts.length > 0;
  const wantsAverage = resolved.intents.includes('gameweek-average');
  const wantsFixture = resolved.intents.includes('fixture-result');

  // A named player in a named gameweek: the one lookup the archive answers exactly.
  for (const playerId of resolved.playerIds) {
    for (const gameweek of gameweeks) {
      const chunk = index.playerGameweekChunk(playerId, gameweek);
      if (chunk === null) continue;
      keyed = true;
      pushUnique(into, {
        chunk,
        score: SCORE_EXACT_PLAYER_GAMEWEEK,
        matchedOn: `player ${playerId} + gameweek ${gameweek}`,
      });
    }
  }

  // A named player with no gameweek, or one asked about over the season.
  const wantsSeason =
    resolved.intents.includes('player-season-points') ||
    resolved.intents.includes('player-ownership') ||
    resolved.intents.includes('player-price') ||
    gameweeks.length === 0;
  if (wantsSeason) {
    for (const playerId of resolved.playerIds) {
      const chunk = index.playerSeasonChunk(playerId);
      if (chunk === null) continue;
      keyed = true;
      pushUnique(into, {
        chunk,
        score: SCORE_PLAYER_SEASON,
        matchedOn: `player ${playerId} season total`,
      });
    }
  }

  // Only answer "who scored most" for gameweeks the question actually named.
  // Falling back to gameweek 1 would answer a season-wide question with one
  // arbitrary week, which reads as an answer and is not one.
  if (wantsTopScorers) {
    for (const gameweek of gameweeks) {
      const chunk = index.gameweekTopScorersChunk(gameweek);
      if (chunk === null) continue;
      keyed = true;
      pushUnique(into, {
        chunk,
        score: SCORE_TOP_SCORERS,
        matchedOn: `top scorers in gameweek ${gameweek}`,
      });
    }
  }

  // "Highest scoring <club> player" is a season question about a squad.
  if (wantsTopScorers && gameweeks.length === 0 && resolved.teamIds.length > 0) {
    for (const chunk of index.teamSeasonChunks()) {
      if (chunk.metadata.teamId === null || !resolved.teamIds.includes(chunk.metadata.teamId)) {
        continue;
      }
      keyed = true;
      pushUnique(into, { chunk, score: SCORE_TOP_SCORERS, matchedOn: 'club season summary' });
    }
  }

  if (wantsCohort) {
    for (const gameweek of gameweeks.length > 0 ? gameweeks : []) {
      for (const chunk of index.cohortGameweekChunks(gameweek)) {
        const cohort = chunk.metadata.cohort;
        if (
          resolved.cohorts.length > 0 &&
          (cohort === null || !resolved.cohorts.includes(cohort))
        ) {
          continue;
        }
        keyed = true;
        pushUnique(into, {
          chunk,
          score: SCORE_COHORT,
          matchedOn: `cohort ${cohort ?? 'any'} in gameweek ${gameweek}`,
        });
      }
    }
  }

  if (wantsAverage || gameweeks.length > 0) {
    for (const gameweek of gameweeks) {
      const chunk = index.gameweekSummaryChunk(gameweek);
      if (chunk === null) continue;
      // A gameweek summary alongside a player lookup is context, not the answer,
      // so it only counts as a keyed hit when the question asked about the week.
      if (wantsAverage) keyed = true;
      pushUnique(into, {
        chunk,
        score: wantsAverage ? SCORE_GAMEWEEK_SUMMARY : SCORE_FIXTURE,
        matchedOn: `gameweek ${gameweek} summary`,
      });
    }
  }

  // Two clubs and a gameweek pin down one fixture. Reading the verb is then
  // beside the point: "how did Burnley play Man City in GW33" and "what was the
  // Burnley result in GW33" want the same row.
  if (resolved.teamIds.length >= 2 && gameweeks.length > 0) {
    for (const gameweek of gameweeks) {
      for (const chunk of index.fixtureChunks(gameweek)) {
        const home = chunk.metadata.teamId;
        if (home === null) continue;
        const names = chunk.text;
        const bothNamed = resolved.teamIds.filter((teamId) =>
          names.includes(index.teamName(teamId))
        );
        if (bothNamed.length < 2) continue;
        keyed = true;
        pushUnique(into, {
          chunk,
          score: SCORE_FIXTURE_BOTH_CLUBS,
          matchedOn: `fixture between two named clubs in gameweek ${gameweek}`,
        });
      }
    }
  }

  if (wantsFixture && resolved.teamIds.length > 0) {
    const targets = gameweeks.length > 0 ? gameweeks : [null];
    for (const gameweek of targets) {
      const fixtures = index
        .fixtureChunks(gameweek)
        .filter(
          (chunk) =>
            chunk.metadata.teamId !== null && resolved.teamIds.includes(chunk.metadata.teamId)
        )
        .slice(0, MAX_FIXTURES_PER_QUERY);
      for (const chunk of fixtures) {
        keyed = true;
        pushUnique(into, { chunk, score: SCORE_FIXTURE, matchedOn: 'fixture by team' });
      }
    }
  }

  return keyed;
}

/**
 * Nothing retrieved is `none`; a keyed hit is `exact`; text-only overlap is
 * `partial`, which the caller should treat as weaker evidence.
 */
function gradeConfidence(returned: number, keyed: boolean): RetrievalConfidence {
  if (returned === 0) return 'none';
  return keyed ? 'exact' : 'partial';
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

  searchSync(question: string, limit = DEFAULT_RETRIEVAL_LIMIT): RetrievalResult {
    const resolved = parseQuestion(question, { players: this.players, teams: this.teams });

    // A question about a gameweek the archive does not hold gets nothing, not
    // the season summary. Answering "gameweek 45" with season totals reads as
    // an answer to the question that was asked.
    if (resolved.requestedGameweeks.length > 0 && resolved.gameweeks.length === 0) {
      return { chunks: [], confidence: 'none', resolved };
    }

    const candidates = new Map<string, Candidate>();
    const keyed = selectKeyed(this.index, resolved, candidates);

    if (candidates.size < limit) {
      for (const hit of this.lexical.search(question, limit)) {
        if (hit.score < MIN_LEXICAL_SCORE) continue;
        pushUnique(candidates, {
          chunk: hit.chunk,
          score: hit.score,
          matchedOn: `text: ${hit.matchedTerms.join(', ')}`,
        });
      }
    }

    const chunks: ScoredChunk[] = [...candidates.values()]
      .sort((a, b) => b.score - a.score || a.chunk.id.localeCompare(b.chunk.id))
      .slice(0, limit)
      .map((candidate) => ({
        chunk: candidate.chunk,
        score: candidate.score,
        matchedOn: candidate.matchedOn,
      }));

    return { chunks, confidence: gradeConfidence(chunks.length, keyed), resolved };
  }

  search(question: string, limit = DEFAULT_RETRIEVAL_LIMIT): Promise<RetrievalResult> {
    return Promise.resolve(this.searchSync(question, limit));
  }
}
