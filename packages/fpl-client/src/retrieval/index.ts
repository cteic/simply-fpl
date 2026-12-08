export { Bm25Index } from './bm25';
export type { Bm25Hit } from './bm25';
export {
  cohortGameweekChunk,
  cohortLabel,
  fixtureChunk,
  gameweekSummaryChunk,
  gameweekTopScorersChunk,
  playerGameweekChunk,
  playerSeasonChunk,
  positionName,
  teamSeasonChunk,
} from './chunk-text';
export type { PlayerContext, PlayerSeasonTotals, TopScorerEntry } from './chunk-text';
export {
  buildGroundingBlock,
  EVIDENCE_INSTRUCTION,
  hasEvidence,
  NO_EVIDENCE_INSTRUCTION,
  toCitations,
} from './ground';
export type { Citation } from './ground';
export {
  contentTerms,
  nameSimilarity,
  normalizeText,
  parseCohorts,
  parseGameweeks,
  parseRequestedGameweeks,
  parseIntents,
  parseQuestion,
  PlayerNameResolver,
  TeamNameResolver,
  tokenize,
} from './parse-question';
export type { QuestionParsers } from './parse-question';
export { decodePerformance, SeasonIndex, TOP_SCORERS_PER_GAMEWEEK } from './season-index';
export { DEFAULT_RETRIEVAL_LIMIT, MIN_LEXICAL_SCORE, SeasonRetriever } from './search';
export type { SeasonRetrieverOptions } from './search';
export { COHORT_KEYS, CHUNK_KINDS, QUESTION_INTENTS } from './types';
export type {
  ChunkKind,
  ChunkMetadata,
  CohortKey,
  IndexedCohortScore,
  IndexedEvent,
  IndexedFixture,
  IndexedPlayer,
  IndexedTeam,
  Performance,
  PerformanceTuple,
  QuestionIntent,
  ResolvedQuery,
  RetrievalChunk,
  RetrievalConfidence,
  RetrievalResult,
  Retriever,
  ScoredChunk,
  SeasonRetrievalIndex,
} from './types';
export {
  getSeasonRetriever,
  resetSeasonRetriever,
  SEASON_RETRIEVAL_INDEX,
} from './season-retriever-singleton';
