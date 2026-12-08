export { createFplClient, fplClient } from './client';
export { isFplEntryHistory, isFplEntryTransfer, isFplEntryTransfers } from './entry-guards';
export { computeDefConProgress, computeSeasonDefConRate } from './defcon';
export type { SeasonDefConRate } from './defcon';
export {
  APPROX_TOTAL_FPL_ENTRIES,
  buildLiveLeagueTable,
  calculateLivePoints,
  computeRankDetails,
  estimateLiveRank,
  estimateLiveRankFromCurve,
  estimateLiveRankSmart,
  formatTimeRemaining,
  getCurrentGameweek,
  getCurrentSeasonYear,
  getNextDeadline,
  getNextGameweek,
  getRankedEntryCount,
} from './live-rank';
export type {
  CurveEstimateInput,
  EstimateLiveRankSmartOptions,
  LiveRankEstimate,
  LiveRankInput,
  NextDeadline,
  RankDetails,
  RankDetailsInput,
  RankEstimateSource,
} from './live-rank';
export { formatPrice, predictPriceChanges } from './price-changes';
export {
  GLOBAL_LEAGUE_ID,
  RANK_CURVE_MIN_SAMPLES,
  RANK_CURVE_PAGE_SIZE,
  RANK_CURVE_SAMPLE_PAGES,
  buildRankCurve,
  curveMatchesGameweek,
  formatCompactRank,
  pointsForRank,
  rankForPoints,
} from './rank-curve';
export {
  DEFAULT_TARGET_RANKS,
  REACHABLE_GW_POINTS,
  computeRankTargets,
  seasonHighestGwScore,
} from './rank-targets';
export type { RankTargetsInput } from './rank-targets';
export {
  OWNERSHIP_WEIGHT_CALIBRATION,
  estimateFieldAverageFromOwnership,
  resolveFieldLiveAverage,
} from './field-average';
export type {
  FieldAverageSource,
  FieldLiveAverage,
  ResolveFieldLiveAverageInput,
} from './field-average';
export { computeScoreDistribution } from './score-distribution';
export type { ScoreDistributionOptions } from './score-distribution';
export {
  DistributionUnavailableError,
  estimateLiveRankFromDistribution,
  estimateRankFromScore,
  hasDistribution,
  loadDistribution,
  scoreToPercentile,
} from './estimate-rank';
export type {
  DistributionRankEstimate,
  DistributionRankInput,
  LoadDistributionOptions,
} from './estimate-rank';
export { DISTRIBUTION_GAMEWEEKS } from './score-distributions/distributions.generated';
export { describeLeaguePosition, getGameweekPhase, getPlanningGameweek } from './league-position';
export { diffLiveSquadEvents } from './live-events';
export type { DiffLiveSquadEventsInput } from './live-events';
export { buildSeasonStory, seasonSparklinePoints } from './season-story';
export type { SparklineBox } from './season-story';
export { buildSlimBootstrap } from './slim-bootstrap';
export { buildSlimFixtures } from './slim-fixtures';
export { buildSlimLeague } from './slim-league';
export { parseEntryId } from './parse-entry-id';
export { getKitUrl } from './kits';
export type { KitUrlOptions } from './kits';
export { getClubColor } from './club-colors';
export { predictBonusPoints } from './bonus-points';
export type { BonusPrediction } from './bonus-points';
export { applyAutosubs } from './autosubs';
export { computeHeadToHead } from './head-to-head';
export type {
  ComputeHeadToHeadArgs,
  HeadToHead,
  HeadToHeadFixtureStatus,
  HeadToHeadPosition,
  HeadToHeadRemaining,
  HeadToHeadSide,
  HeadToHeadSwing,
  HeadToHeadSwingEvent,
  HeadToHeadSwingEventType,
} from './head-to-head';
export { collateTeamNews, filterNewsForPicks, hasPlayerNews } from './news';
export { deriveScoutEvents } from './scout-events';
export type { DeriveScoutEventsOptions } from './scout-events';
export { buildDeadlineBrief } from './deadline-brief';
export type { DeadlineBrief } from './deadline-brief';
export { buildLeaguePress } from './league-press';
export type {
  BuildLeaguePressOptions,
  LeaguePress,
  LeaguePressStanding,
  PressTeamRef,
} from './league-press';
export {
  CAPTAIN_LOYALTY_THRESHOLD,
  buildRivalProfile,
  currentSquad,
  predictCaptain,
} from './rival-profile';
export type { BuildRivalProfileOptions, CaptainField } from './rival-profile';
export { simulateWhatIf } from './what-if-simulator';
export type { WhatIfInput, WhatIfResult, WhatIfSwap, WhatIfSwapType } from './what-if-simulator';
export {
  buildSamples,
  buildSamplesForEntry,
  RANK_BANDS,
  replayArchive,
  scoreSample,
} from './rank-accuracy/replay-archive';
export type {
  ArchiveBootstrap,
  ArchiveEntry,
  ArchiveGwHistory,
  BandStats,
  PointsMode,
  RankBand,
  ReplayResult,
  ReplaySample,
  ScoredSample,
} from './rank-accuracy/replay-archive';
export { mulberry32, pickWeightedIndex } from './simulator/prng';
export {
  isRecordingRow,
  normaliseRecordingRows,
  parseRecording,
  recordingElapsedSeconds,
  recordingToJsonl,
} from './simulator/recording';
export type { RecordingRow } from './simulator/recording';
export {
  DEF_TYPE,
  FWD_TYPE,
  GK_TYPE,
  MID_TYPE,
  buildManagerPool,
  expandManager,
} from './simulator/manager-pool';
export type {
  BuildManagerPoolArgs,
  CompactManager,
  Formation,
  ManagerDistribution,
  SquadPlayer,
} from './simulator/manager-pool';
export {
  buildExpectedCurve,
  findFrameNearElapsed,
  meanScore,
  scorePoolFrame,
} from './simulator/expected-curve';
export type {
  BuildExpectedCurveArgs,
  ExpectedCurve,
  ExpectedCurvePoint,
} from './simulator/expected-curve';

export {
  Bm25Index,
  buildGroundingBlock,
  CHUNK_KINDS,
  COHORT_KEYS,
  contentTerms,
  DEFAULT_RETRIEVAL_LIMIT,
  decodePerformance,
  EVIDENCE_INSTRUCTION,
  getSeasonRetriever,
  hasEvidence,
  MIN_LEXICAL_SCORE,
  NO_EVIDENCE_INSTRUCTION,
  nameSimilarity,
  normalizeText,
  parseCohorts,
  parseGameweeks,
  parseIntents,
  parseRequestedGameweeks,
  parseQuestion,
  PlayerNameResolver,
  QUESTION_INTENTS,
  resetSeasonRetriever,
  SEASON_RETRIEVAL_INDEX,
  SeasonIndex,
  SeasonRetriever,
  TeamNameResolver,
  toCitations,
  tokenize,
  TOP_SCORERS_PER_GAMEWEEK,
} from './retrieval';
export type {
  ChunkKind,
  ChunkMetadata,
  Citation,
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
} from './retrieval';
