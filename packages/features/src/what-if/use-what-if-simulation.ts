import { useState } from 'react';

import { simulateWhatIf } from '@simplyfpl/fpl-client';
import type {
  BonusPrediction,
  RankForPoints,
  WhatIfResult,
  WhatIfSwap,
} from '@simplyfpl/fpl-client';
import type { FplBootstrapStatic, FplEntryGameweekPicks, FplLiveGameweek } from '@simplyfpl/types';

export type { WhatIfResult, WhatIfSwap };

export interface UseWhatIfSimulationInput {
  picks: FplEntryGameweekPicks | null | undefined;
  liveGw: FplLiveGameweek | null | undefined;
  bootstrap: FplBootstrapStatic | null | undefined;
  preGwRank: number;
  currentLivePoints: number;
  avgEntryScore: number;
  /** The bonus the live figure counts, so both scores include the same bonus. */
  bonusMap?: Map<number, BonusPrediction> | undefined;
  /** The live-rank estimator. Without it the flat model prices the change. */
  rankForPoints?: RankForPoints | null | undefined;
}

export interface UseWhatIfSimulationResult {
  result: WhatIfResult | null;
  activeSwap: WhatIfSwap | null;
  simulate: (swap: WhatIfSwap) => void;
  reset: () => void;
}

export function useWhatIfSimulation({
  picks,
  liveGw,
  bootstrap,
  preGwRank,
  currentLivePoints,
  avgEntryScore,
  bonusMap,
  rankForPoints,
}: UseWhatIfSimulationInput): UseWhatIfSimulationResult {
  const [result, setResult] = useState<WhatIfResult | null>(null);
  const [activeSwap, setActiveSwap] = useState<WhatIfSwap | null>(null);

  const simulate = (swap: WhatIfSwap) => {
    if (!picks || !liveGw || !bootstrap) {
      setResult(null);
      setActiveSwap(null);
      return;
    }
    const computed = simulateWhatIf({
      picks,
      liveGw,
      swap,
      preGwRank,
      avgEntryScore,
      currentLivePoints,
      ...(bonusMap ? { bonusMap } : {}),
      ...(rankForPoints ? { rankForPoints } : {}),
    });
    setResult(computed);
    setActiveSwap(swap);
  };

  const reset = () => {
    setResult(null);
    setActiveSwap(null);
  };

  return { result, activeSwap, simulate, reset };
}
