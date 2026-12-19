import { buildRankCurve, rankForPoints } from '@simplyfpl/fpl-client';
import type { RankCurve, RankCurveSample } from '@simplyfpl/types';

import type { ReplayField, ReplayManifest } from './types';

/** How far either side of the mean the curve is sampled, in spreads. */
const CURVE_SPAN_SDS = 6;

// Abramowitz and Stegun 7.1.26. Must match scripts/build-replay-bundle.mjs
// exactly: the bundle's settled ranks come from the same arithmetic.
function normalCdf(z: number): number {
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const poly =
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t;
  return 0.5 * (1 + sign * (1 - poly * Math.exp(-x * x)));
}

function rankFor(rankedCount: number, z: number): number {
  return Math.max(1, Math.round(rankedCount * (1 - normalCdf(z))));
}

/**
 * Points added to every total on the curve, and to the manager's total, so the
 * low tail stays above zero. A curve cannot hold negative totals, and early in
 * gameweek 1 the field's mean is zero. Shifting both sides leaves every lookup
 * unchanged.
 */
export function curveOffset(field: ReplayField): number {
  return Math.max(0, Math.ceil(CURVE_SPAN_SDS * field.sd - field.mean));
}

/**
 * A points-to-rank curve for a normal field, sampled at every whole total so a
 * whole-number lookup returns the model's rank exactly. Totals are shifted up
 * by `curveOffset(field)`.
 */
export function normalFieldCurve(input: {
  gw: number;
  rankedCount: number;
  field: ReplayField;
}): RankCurve | null {
  const { gw, rankedCount, field } = input;
  if (rankedCount <= 0 || field.sd <= 0) return null;
  const offset = curveOffset(field);
  const low = Math.floor(field.mean - CURVE_SPAN_SDS * field.sd);
  const high = Math.ceil(field.mean + CURVE_SPAN_SDS * field.sd);
  const samples: RankCurveSample[] = [];
  for (let total = low; total <= high; total += 1) {
    const rank = rankFor(rankedCount, (total - field.mean) / field.sd);
    samples.push({ totalPoints: total + offset, rank });
  }
  return buildRankCurve({ gw, rankedCount, samples, builtAt: 'replay' });
}

export interface ReplayFieldState {
  /** The curve the live estimator reads, labelled as the previous gameweek's. */
  curve: RankCurve;
  /** What the field has scored so far this gameweek. */
  fieldAverage: number;
  /** The demo manager's total before this gameweek, on the curve's shifted scale. */
  preGwTotal: number;
  /** Where the demo manager stood before this gameweek. */
  preGwRank: number;
}

function fieldAfter(manifest: ReplayManifest, gw: number): ReplayField | undefined {
  return manifest.ranksByGw[String(gw)]?.field;
}

// Before gameweek 1 every entry is on zero, spread as wide as one gameweek.
function fieldBefore(manifest: ReplayManifest, gw: number, after: ReplayField) {
  return gw <= 1 ? { mean: 0, sd: after.sd } : fieldAfter(manifest, gw - 1);
}

// The spread grows from the previous gameweek's to this one's. The ends are
// taken as stored so full time lands exactly on the bundle's settled rank.
function spreadAt(before: ReplayField, after: ReplayField, progress: number): number {
  if (progress <= 0) return before.sd;
  if (progress >= 1) return after.sd;
  return before.sd + (after.sd - before.sd) * progress;
}

function preGwStanding(manifest: ReplayManifest, gw: number): { total: number; rank: number } {
  const prior = gw <= 1 ? undefined : manifest.ranksByGw[String(gw - 1)];
  return { total: prior?.total_points ?? 0, rank: prior?.overall_rank ?? 0 };
}

export interface ReplayFieldInput {
  manifest: ReplayManifest;
  gw: number;
  /** How far through the gameweek, from 0 at kickoff to 1 at full time. */
  progress: number;
  /** The gameweek's final average score. */
  gwAverage: number;
}

/**
 * The synthetic field part-way through a replayed gameweek.
 *
 * Before the gameweek the field is the previous gameweek's; at full time it is
 * this gameweek's. In between, the field has scored `progress` of the
 * gameweek's average and its spread has grown in step. The live estimate
 * reads the curve at (pre-gameweek total + live points - field average), so it
 * starts on the previous settled rank and finishes on this one.
 *
 * Returns null for a bundle built before the field was recorded, so the caller
 * can fall back to the flat estimate.
 */
export function replayFieldAt(input: ReplayFieldInput): ReplayFieldState | null {
  const { manifest, gw, gwAverage } = input;
  const rankedCount = manifest.rankedCount ?? 0;
  const after = fieldAfter(manifest, gw);
  const before = after ? fieldBefore(manifest, gw, after) : undefined;
  if (!after || !before || rankedCount <= 0) return null;

  const progress = Math.min(Math.max(input.progress, 0), 1);
  const field = { mean: before.mean, sd: spreadAt(before, after, progress) };
  const curve = normalFieldCurve({ gw: gw - 1, rankedCount, field });
  if (!curve) return null;

  const offset = curveOffset(field);
  const standing = preGwStanding(manifest, gw);
  // Gameweek 1 has no settled rank yet: everyone is level, mid-table.
  const preGwRank = gw <= 1 ? rankForPoints(curve, offset) : standing.rank;
  return {
    curve,
    fieldAverage: gwAverage * progress,
    preGwTotal: standing.total + offset,
    preGwRank,
  };
}
