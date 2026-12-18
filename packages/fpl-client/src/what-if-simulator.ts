import type { FplEntryGameweekPicks, FplLiveGameweek } from '@simplyfpl/types';

import type { BonusPrediction } from './bonus-points';
import { calculateLivePoints, estimateLiveRank } from './live-rank';
import type { LiveRankEstimate } from './live-rank';

export type WhatIfSwapType = 'captain' | 'transfer';

export interface WhatIfSwap {
  type: WhatIfSwapType;
  from: number;
  to: number;
}

export interface WhatIfResult {
  newLivePoints: number;
  deltaPoints: number;
  newEstimatedRank: number;
  deltaRank: number;
  rankPercentile: number;
}

const APPROX_TOTAL_ENTRIES = 10_000_000;

function clonePicks(picks: FplEntryGameweekPicks): FplEntryGameweekPicks {
  return { ...picks, picks: picks.picks.map((p) => ({ ...p })) };
}

function applyCaptainSwap(
  picks: FplEntryGameweekPicks,
  fromId: number,
  toId: number
): FplEntryGameweekPicks | null {
  if (fromId === toId) return null;
  const isTripleCaptain = picks.active_chip === '3xc';
  const captainMultiplier = isTripleCaptain ? 3 : 2;
  const cloned = clonePicks(picks);
  const activePicks = cloned.picks.filter((p) => p.position <= 11);
  const fromPick = activePicks.find((p) => p.element === fromId);
  const toPick = activePicks.find((p) => p.element === toId);
  if (!fromPick || !toPick) return null;
  fromPick.is_captain = false;
  fromPick.multiplier = 1;
  toPick.is_captain = true;
  toPick.multiplier = captainMultiplier;
  return cloned;
}

function applyTransferSwap(
  picks: FplEntryGameweekPicks,
  fromId: number,
  toId: number
): FplEntryGameweekPicks | null {
  if (fromId === toId) return null;
  const isTripleCaptain = picks.active_chip === '3xc';
  const captainMultiplier = isTripleCaptain ? 3 : 2;
  const cloned = clonePicks(picks);
  const targetPick = cloned.picks.find((p) => p.element === fromId && p.position <= 11);
  if (!targetPick) return null;
  const wasCaptain = targetPick.is_captain;
  targetPick.element = toId;
  if (wasCaptain) {
    targetPick.is_captain = true;
    targetPick.multiplier = captainMultiplier;
  }
  return cloned;
}

/**
 * The live rank for a gameweek score, from the same estimator as the live-rank
 * figure. Null when that estimator has nothing to say, for example once the
 * gameweek has settled.
 */
export type RankForPoints = (livePoints: number) => LiveRankEstimate | null;

export interface WhatIfInput {
  picks: FplEntryGameweekPicks;
  liveGw: FplLiveGameweek;
  swap: WhatIfSwap;
  preGwRank: number;
  avgEntryScore: number;
  currentLivePoints: number;
  bonusMap?: Map<number, BonusPrediction>;
  /**
   * Prices both scores. Pass the live-rank estimator so a what-if agrees with
   * the rank on screen. Without one, or when it returns null, the flat
   * 700-places-per-point model is used.
   */
  rankForPoints?: RankForPoints;
}

export function simulateWhatIf({
  picks,
  liveGw,
  swap,
  preGwRank,
  avgEntryScore,
  currentLivePoints,
  bonusMap,
  rankForPoints,
}: WhatIfInput): WhatIfResult | null {
  const modifiedPicks =
    swap.type === 'captain'
      ? applyCaptainSwap(picks, swap.from, swap.to)
      : applyTransferSwap(picks, swap.from, swap.to);

  if (!modifiedPicks) return null;

  const newLivePoints = calculateLivePoints(modifiedPicks, liveGw, bonusMap);
  const deltaPoints = newLivePoints - currentLivePoints;

  const rankFor = (points: number): number =>
    (rankForPoints?.(points) ?? estimateLiveRank(preGwRank, points, avgEntryScore)).liveRank;
  const newEstimatedRank = rankFor(newLivePoints);
  const deltaRank = rankFor(currentLivePoints) - newEstimatedRank;
  const rankPercentile = Math.max(
    0,
    Math.min(100, (1 - newEstimatedRank / APPROX_TOTAL_ENTRIES) * 100)
  );

  return { newLivePoints, deltaPoints, newEstimatedRank, deltaRank, rankPercentile };
}
