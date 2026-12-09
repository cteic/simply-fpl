/**
 * The retrieval entry point, exported as `@simplyfpl/fpl-client/retrieval`.
 *
 * Deliberately separate from the package's main barrel. Importing the
 * retriever pulls in the committed season index, which is 856 KB of source.
 * Re-exporting it from the main barrel made every consumer of this package
 * load and parse the whole artifact, which bundlers tree-shake away but test
 * runners do not: the Frank and MCP specs started timing out under load.
 */
export { buildGroundingBlock, NO_EVIDENCE_INSTRUCTION, toCitations } from './ground';
export type { Citation } from './ground';
export { getSeasonRetriever } from './season-retriever-singleton';
export { SeasonRetriever } from './search';
export type {
  RetrievalChunk,
  RetrievalConfidence,
  RetrievalResult,
  Retriever,
  ScoredChunk,
  SeasonRetrievalIndex,
} from './types';
