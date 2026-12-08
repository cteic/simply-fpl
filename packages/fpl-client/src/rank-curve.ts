import type { RankCurve, RankCurvePoint, RankCurveSample } from '@simplyfpl/types';

/**
 * Pages of the global classic league (id 314) to sample when building a curve.
 *
 * Each page holds 50 entries, so page N starts at rank (N-1)*50+1. The plan is
 * dense at the top, where a handful of points separates thousands of ranks and
 * where managers care most, and sparse through the middle where the curve is
 * close to straight.
 *
 * Against 20 held-out pages the sampled curve reproduces the real one to a
 * 1.17% median absolute error, worst case 9.54%. That is the sampling cost,
 * not the live-rank error: a live estimate also has to guess what the field
 * has scored, which is the larger term. See
 * scripts/measure-rank-curve.mjs and
 * docs/notes/fpl-api-surface-2026-11-26.md.
 */
export const RANK_CURVE_SAMPLE_PAGES: readonly number[] = [
  1, 2, 3, 4, 6, 8, 10, 13, 17, 20, 25, 32, 40, 48, 60, 80, 100, 120, 150, 200, 250, 320, 400, 1000,
  2000, 4000, 7000, 11000, 16000, 23000, 32000, 43000, 56000, 71000, 88000, 107000, 128000, 150000,
  172000, 194000, 212000, 222000,
];

export const GLOBAL_LEAGUE_ID = 314;
export const RANK_CURVE_PAGE_SIZE = 50;

/** Fewer points than this and interpolation is not worth trusting. */
export const RANK_CURVE_MIN_SAMPLES = 8;

/**
 * Whether this curve describes the gameweek immediately before the live one.
 *
 * The curve maps settled cumulative totals, and a manager's pre-gameweek total
 * is on that same scale only for the gameweek that just finished. Serving a
 * curve one gameweek stale shifts the whole x-axis by a gameweek's scoring,
 * which moved estimates by around 40% when measured, with nothing to show
 * anything was wrong. So mismatches are refused rather than estimated.
 */
export function curveMatchesGameweek(curve: RankCurve, gw: number): boolean {
  return Number.isFinite(gw) && curve.gw === gw - 1;
}

function isUsableSample(sample: RankCurveSample): boolean {
  return (
    Number.isFinite(sample.rank) &&
    Number.isFinite(sample.totalPoints) &&
    sample.rank >= 1 &&
    sample.totalPoints >= 0
  );
}

/**
 * Normalise raw sampled pages into a curve: one point per distinct total,
 * sorted by points descending (so rank ascends), keeping the best rank seen at
 * each total. Returns null when too few usable samples came back to
 * interpolate between.
 */
export function buildRankCurve(input: {
  gw: number;
  rankedCount: number;
  samples: RankCurveSample[];
  builtAt?: string;
}): RankCurve | null {
  const bestRankByPoints = new Map<number, number>();
  for (const sample of input.samples) {
    if (!isUsableSample(sample)) continue;
    const existing = bestRankByPoints.get(sample.totalPoints);
    if (existing === undefined || sample.rank < existing) {
      bestRankByPoints.set(sample.totalPoints, sample.rank);
    }
  }

  const points: RankCurvePoint[] = [...bestRankByPoints.entries()]
    .map(([totalPoints, rank]) => ({ totalPoints, rank }))
    .sort((a, b) => b.totalPoints - a.totalPoints);

  if (points.length < RANK_CURVE_MIN_SAMPLES) return null;

  return {
    gw: input.gw,
    rankedCount: input.rankedCount,
    builtAt: input.builtAt ?? new Date().toISOString(),
    points,
  };
}

function hasPoints(curve: RankCurve): boolean {
  return Array.isArray(curve.points) && curve.points.length > 0;
}

function rankBelowLastSample(curve: RankCurve, last: RankCurveSample, totalPoints: number): number {
  const floor = Math.max(curve.rankedCount, last.rank);
  if (totalPoints <= 0 || last.totalPoints <= 0) return floor;
  const fraction = (last.totalPoints - totalPoints) / last.totalPoints;
  const rank = last.rank + fraction * (floor - last.rank);
  return Math.max(1, Math.min(floor, Math.round(rank)));
}

function rankBetweenSamples(curve: RankCurve, totalPoints: number): number | null {
  for (let i = 0; i < curve.points.length - 1; i += 1) {
    const hi = curve.points[i];
    const lo = curve.points[i + 1];
    if (!hi || !lo) continue;
    if (totalPoints <= hi.totalPoints && totalPoints >= lo.totalPoints) {
      const span = hi.totalPoints - lo.totalPoints;
      if (span === 0) return Math.max(1, hi.rank);
      const fraction = (hi.totalPoints - totalPoints) / span;
      const rank = hi.rank + fraction * (lo.rank - hi.rank);
      return Math.max(1, Math.min(curve.rankedCount, Math.round(rank)));
    }
  }
  return null;
}

function pointsBetweenSamples(curve: RankCurve, rank: number): number | null {
  for (let i = 0; i < curve.points.length - 1; i += 1) {
    const hi = curve.points[i];
    const lo = curve.points[i + 1];
    if (!hi || !lo) continue;
    if (rank >= hi.rank && rank <= lo.rank) {
      const span = lo.rank - hi.rank;
      if (span === 0) return hi.totalPoints;
      const fraction = (rank - hi.rank) / span;
      const points = hi.totalPoints + fraction * (lo.totalPoints - hi.totalPoints);
      return Math.round(points);
    }
  }
  return null;
}

/**
 * The rank a given total-points figure sits at, interpolated linearly between
 * the two sampled points that bracket it.
 *
 * Above the best sampled total the curve clamps to that sample's rank: nobody
 * outscores the leader, so there is nothing above rank 1 to interpolate to.
 *
 * Below the worst sampled total it interpolates down to an implicit anchor at
 * zero points and the full field size, since an entry on no points is last.
 * That keeps the curve continuous rather than stepping to the floor, and the
 * tail is sparse enough that a straight line is as much as the samples
 * support.
 */
export function rankForPoints(curve: RankCurve, totalPoints: number): number {
  if (!hasPoints(curve)) return curve.rankedCount;

  const first = curve.points[0];
  const last = curve.points[curve.points.length - 1];
  if (!first || !last) return curve.rankedCount;

  if (totalPoints >= first.totalPoints) return Math.max(1, first.rank);

  if (totalPoints <= last.totalPoints) return rankBelowLastSample(curve, last, totalPoints);

  return (
    rankBetweenSamples(curve, totalPoints) ??
    Math.min(Math.max(curve.rankedCount, last.rank), last.rank)
  );
}

/**
 * The inverse: the total points a given rank corresponds to. This is what
 * answers "what do I need to score to reach rank N".
 */
export function pointsForRank(curve: RankCurve, rank: number): number {
  if (!hasPoints(curve)) return 0;

  const first = curve.points[0];
  const last = curve.points[curve.points.length - 1];
  if (!first || !last) return 0;

  if (rank <= first.rank) return first.totalPoints;
  if (rank >= last.rank) return last.totalPoints;

  return pointsBetweenSamples(curve, rank) ?? last.totalPoints;
}

/**
 * Shorten a rank for a label: 10000 reads as 10k, 1000000 as 1M.
 *
 * Only exact thousands and millions shorten. 4,362,395 stays as 4,362,395,
 * because "4M" in a target line would read as a target rather than a rounding
 * of where someone already is.
 *
 * This sits beside the curve rather than in packages/utils because neither app
 * declares utils as a dependency, and formatPrice and formatTimeRemaining
 * already live in this package for the same reason.
 */
export function formatCompactRank(rank: number): string {
  if (!Number.isFinite(rank) || rank <= 0) return '\u2014';
  if (rank % 1_000_000 === 0) return `${rank / 1_000_000}M`;
  if (rank % 1_000 === 0) return `${rank / 1_000}k`;
  return rank.toLocaleString();
}
