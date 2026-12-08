import { SeasonRetriever } from './search';
import { SEASON_RETRIEVAL_INDEX } from './season-index.generated';

/**
 * The retriever over the committed 2025-26 archive.
 *
 * Built on first use and held for the life of the module, because the
 * constructor walks all ~11,400 performance rows to build its lookups. On
 * Workers that means one build per isolate, not one per request.
 */
let cached: SeasonRetriever | null = null;

export function getSeasonRetriever(): SeasonRetriever {
  cached ??= new SeasonRetriever(SEASON_RETRIEVAL_INDEX);
  return cached;
}

/** Only for tests that need a retriever built from a different artifact. */
export function resetSeasonRetriever(): void {
  cached = null;
}

export { SEASON_RETRIEVAL_INDEX };
