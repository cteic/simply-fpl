import type { LiveRankEstimate, RankForPoints } from '@simplyfpl/fpl-client';
import type {
  FplBootstrapStatic,
  FplEntry,
  FplEntryGameweekPicks,
  FplEntrySnapshot,
  FplFixture,
  FplLiveGameweek,
} from '@simplyfpl/types';

import type { CohortAggregates } from '@/queries/cohort-aggregates';

export interface LiveRankDataOverride {
  snapshot: FplEntrySnapshot | undefined;
  snapshotLoading: boolean;
  snapshotError: boolean;
  liveGw: FplLiveGameweek | undefined;
  fixtures: FplFixture[] | undefined;
  aggregates?: CohortAggregates | undefined;
  estimate: LiveRankEstimate | null;
  postSubsEstimate: LiveRankEstimate | null;
  /** Prices What if? with the same estimator as the ranks above. */
  rankForPoints?: RankForPoints | null;
  agoMs: number | null;
  replayBanner?: string;
}

export type SubsMode = 'pre' | 'post';

export type WhatIfType = 'captain' | 'transfer';

export interface LiveRankReady {
  entry: FplEntry;
  picks: FplEntryGameweekPicks;
  liveGw: FplLiveGameweek;
  bootstrap: FplBootstrapStatic;
}

export function toLiveRankReady(
  snapshot: FplEntrySnapshot | undefined,
  liveGw: FplLiveGameweek | undefined
): LiveRankReady | null {
  const entry = snapshot?.entry;
  const picks = snapshot?.picks;
  const bootstrap = snapshot?.bootstrap;
  if (!entry || !picks || !liveGw || !bootstrap) return null;
  return { entry, picks, liveGw, bootstrap };
}
