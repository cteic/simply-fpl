import {
  calculateLivePoints,
  predictBonusPoints,
  projectPostSubsPicks,
} from '@simplyfpl/fpl-client';
import type { BonusPrediction, LiveRankEstimate, RankDetails } from '@simplyfpl/fpl-client';
import type { FplBootstrapStatic, FplFixture } from '@simplyfpl/types';
import type { CohortTableRow } from '@simplyfpl/ui';

import type { CohortAggregates } from '@/queries/cohort-aggregates';

import type { LiveRankReady, SubsMode } from './live-rank-types';

export interface LiveRankPoints {
  bonusMap: Map<number, BonusPrediction>;
  livePoints: number;
  avgEntryScore: number;
  postSubsPoints: number;
  projectedPicks: LiveRankReady['picks'] | null;
  preGwRank: number;
  isAutosubsApplied: boolean;
  shouldShowPostSubs: boolean;
  displayedPoints: number;
}

interface PointsInput {
  ready: LiveRankReady | null;
  fixtures: FplFixture[] | undefined;
  bootstrap: FplBootstrapStatic | undefined;
  currentGw: number | null;
  subsMode: SubsMode;
}

function bonusMapFor(
  ready: LiveRankReady | null,
  fixtures: FplFixture[] | undefined
): Map<number, BonusPrediction> {
  return ready && fixtures
    ? predictBonusPoints(ready.liveGw, fixtures, ready.bootstrap)
    : new Map<number, BonusPrediction>();
}

// The same projection as the post-subs rank, so the points and the rank
// shown beside them always describe the same team.
function projectedPicksFor(ready: LiveRankReady | null, fixtures: FplFixture[] | undefined) {
  if (!ready) return null;
  return projectPostSubsPicks({
    picks: ready.picks,
    liveGw: ready.liveGw,
    bootstrap: ready.bootstrap,
    fixtures: fixtures ?? [],
  });
}

export function displayedSquadFor(ready: LiveRankReady | null, points: LiveRankPoints) {
  const { projectedPicks, shouldShowPostSubs } = points;
  if (!ready || !shouldShowPostSubs || !projectedPicks) return ready;
  const picks = projectedPicks.picks
    .map((pick) => ({ ...pick, is_captain: pick.multiplier > 1 }))
    .sort((a, b) => a.position - b.position);
  return { ...ready, picks: { ...projectedPicks, picks } };
}

function livePointsFor(
  ready: LiveRankReady | null,
  bonusMap: Map<number, BonusPrediction>
): number {
  return ready ? calculateLivePoints(ready.picks, ready.liveGw, bonusMap) : 0;
}

function avgEntryScoreFor(
  bootstrap: FplBootstrapStatic | undefined,
  currentGw: number | null
): number {
  return bootstrap?.events.find((e) => e.id === currentGw)?.average_entry_score ?? 0;
}

export function derivePoints(input: PointsInput): LiveRankPoints {
  const { ready, fixtures, bootstrap, currentGw, subsMode } = input;
  const bonusMap = bonusMapFor(ready, fixtures);
  const livePoints = livePointsFor(ready, bonusMap);
  const avgEntryScore = avgEntryScoreFor(bootstrap, currentGw);
  const projectedPicks = projectedPicksFor(ready, fixtures);
  const postSubsPoints =
    ready && projectedPicks ? calculateLivePoints(projectedPicks, ready.liveGw, bonusMap) : 0;
  const preGwRank = ready?.entry.summary_overall_rank ?? 0;
  const isAutosubsApplied = postSubsPoints !== livePoints;
  const shouldShowPostSubs = isAutosubsApplied && subsMode === 'post';
  const displayedPoints = shouldShowPostSubs ? postSubsPoints : livePoints;
  return {
    bonusMap,
    livePoints,
    avgEntryScore,
    postSubsPoints,
    projectedPicks,
    preGwRank,
    isAutosubsApplied,
    shouldShowPostSubs,
    displayedPoints,
  };
}

interface RankDetailsInput {
  estimate: LiveRankEstimate | null;
  postSubsEstimate: LiveRankEstimate | null;
  points: LiveRankPoints;
}

export function rankDetailsFor({
  estimate,
  postSubsEstimate,
  points,
}: RankDetailsInput): RankDetails | null {
  const { preGwRank } = points;
  if (!estimate || !postSubsEstimate || preGwRank <= 0) return null;
  return {
    oldRank: preGwRank,
    preSubsRank: estimate.liveRank,
    postSubsRank: postSubsEstimate.liveRank,
    changePct: (postSubsEstimate.movement / preGwRank) * 100,
  };
}

export function movementLabelFor(activeEstimate: LiveRankEstimate | null): string | null {
  return activeEstimate && activeEstimate.movement !== 0
    ? `${activeEstimate.direction === 'up' ? '↑' : '↓'} ${Math.abs(activeEstimate.movement).toLocaleString()}`
    : null;
}

export interface CaptainSummary {
  captainFromId: number | null;
  captainName: string;
  captainSub: string;
  captainPointsValue: number | null;
}

type CaptainPick = LiveRankReady['picks']['picks'][number];

function captainDetailsFor(ready: LiveRankReady, captainPick: CaptainPick): CaptainSummary {
  const captainPlayer = ready.bootstrap.elements.find((e) => e.id === captainPick.element);
  const captainLive = ready.liveGw.elements.find((e) => e.id === captainPick.element);
  const isCaptainTbp = (captainLive?.stats.minutes ?? 0) === 0;
  const captainPts = (captainLive?.stats.total_points ?? 0) * captainPick.multiplier;
  return {
    captainFromId: captainPick.element,
    captainName: captainPlayer?.web_name ?? '—',
    captainSub: `×${captainPick.multiplier} · ${isCaptainTbp ? 'TBP' : `${captainPts} pts`}`,
    captainPointsValue: isCaptainTbp ? null : captainPts,
  };
}

export function captainSummaryFor(ready: LiveRankReady | null): CaptainSummary {
  const captainPick = ready ? ready.picks.picks.find((p) => p.is_captain) : undefined;
  if (ready && captainPick) return captainDetailsFor(ready, captainPick);
  return {
    captainFromId: null,
    captainName: '—',
    captainSub: 'no captain set',
    captainPointsValue: null,
  };
}

function roundedOrDash(value: number | null | undefined): number | string {
  return value != null ? Math.round(value) : '—';
}

interface CohortRowsInput {
  aggregates: CohortAggregates | undefined;
  isReady: boolean;
  livePoints: number;
  playersPlayed: number | null;
  captainPointsValue: number | null;
}

// The cohort aggregates currently expose only an average score per tier; the
// per-stat breakdowns aren't aggregated yet, so those cohort columns show an
// em-dash placeholder rather than collapsing the table to a single row.
export function cohortRowsFor(input: CohortRowsInput): CohortTableRow[] {
  const { aggregates, isReady, livePoints, playersPlayed, captainPointsValue } = input;
  if (!aggregates || !isReady) return [];
  return [
    {
      label: 'Score',
      you: livePoints,
      top10k: roundedOrDash(aggregates.tiers.top_10k?.avg_event_points),
      overall: roundedOrDash(aggregates.tiers.overall?.avg_event_points),
      legendary: roundedOrDash(aggregates.tiers.legendary?.avg_event_points),
    },
    {
      label: 'Players played',
      you: playersPlayed ?? '—',
      top10k: '—',
      overall: '—',
      legendary: '—',
    },
    { label: 'Budget played', you: '—', top10k: '—', overall: '—', legendary: '—' },
    {
      label: 'Captain pts',
      you: captainPointsValue ?? '—',
      top10k: '—',
      overall: '—',
      legendary: '—',
    },
  ];
}
