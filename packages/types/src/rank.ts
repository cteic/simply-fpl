export interface ScorePercentiles {
  p1: number;
  p5: number;
  p10: number;
  p25: number;
  p50: number;
  p75: number;
  p90: number;
  p95: number;
  p99: number;
}

export interface ScoreHistogramBin {
  min: number;
  max: number;
  count: number;
}

/**
 * One sampled row from the global league: an exact rank and the total points
 * the entry at that rank had when the gameweek settled.
 */
export interface RankCurveSample {
  rank: number;
  totalPoints: number;
}

export interface RankCurvePoint {
  totalPoints: number;
  rank: number;
}

export interface RankTarget {
  /** The rank being aimed at. */
  rank: number;
  /** Cumulative total needed to finish the gameweek on that rank. */
  totalPointsNeeded: number;
  /** Gameweek points needed in all, including what is already banked. */
  gwPointsNeeded: number;
  /** Further points needed from the live position. Zero or less means reached. */
  pointsFromHere: number;
  achieved: boolean;
  /** Whether the points still needed are plausible in one gameweek. */
  reachable: boolean;
}

export interface RankTargets {
  /** Where the manager stands right now, off the same curve. */
  liveRank: number;
  /** The curve's view of where they started, for comparison with FPL's rank. */
  holdRank: number;
  /** Gameweek points that leave them on their pre-gameweek rank. */
  holdPoints: number;
  /** Further points needed from here to hold. Zero or less means already safe. */
  holdFromHere: number;
  targets: RankTarget[];
  /** The nearest milestone still ahead of them, or null when none is. */
  nextTarget: RankTarget | null;
}

/**
 * FPL's own points-to-rank mapping for the whole field, sampled from the
 * global classic league. `points` is sorted by totalPoints descending.
 */
export interface RankCurve {
  gw: number;
  rankedCount: number;
  builtAt: string;
  points: RankCurvePoint[];
}

export interface ScoreDistribution {
  sampleSize: number;
  min: number;
  max: number;
  mean: number;
  median: number;
  percentiles: ScorePercentiles;
  histogram: ScoreHistogramBin[];
}

export type RankDistributionCohort = 'overall' | 'top_100k' | 'top_10k' | 'top_1k' | 'legendary';

export interface RankDistribution extends ScoreDistribution {
  gw: number;
  season: number;
  cohort: RankDistributionCohort;
}

export interface ScoreDistributionFileCohorts {
  top_10k?: ScoreDistribution;
  top_1k?: ScoreDistribution;
  top_100k?: ScoreDistribution;
  overall?: ScoreDistribution;
  legendary?: ScoreDistribution;
}

export interface ScoreDistributionFile {
  gw: number;
  season: number;
  builtAt: string;
  binSize: number;
  cohorts: ScoreDistributionFileCohorts;
}

export type Percentiles = ScorePercentiles;
