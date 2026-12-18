'use client';

import { useState } from 'react';

import { liveBattle, liveRank } from '@simplyfpl/features';
import type { BonusPrediction, LiveRankEstimate, RankDetails } from '@simplyfpl/fpl-client';
import type { FplEntrySnapshot, FplFixture } from '@simplyfpl/types';
import type { CohortTableRow } from '@simplyfpl/ui';

import type { LivePitchColumnProps } from './live-pitch-column';
import {
  captainSummaryFor,
  cohortRowsFor,
  derivePoints,
  movementLabelFor,
  rankDetailsFor,
} from './live-rank-derive';
import type { CaptainSummary, LiveRankPoints } from './live-rank-derive';
import {
  benchPlayers,
  defconGwPointsFor,
  deriveFormation,
  playersPlayedFor,
  provisionalBonusTotalFor,
  rowsForFormation,
} from './live-rank-squad';
import { buildTiles } from './live-rank-tiles';
import type { LiveRankTile } from './live-rank-tiles';
import { toLiveRankReady } from './live-rank-types';
import type { LiveRankDataOverride, LiveRankReady, SubsMode } from './live-rank-types';
import {
  useAgoMs,
  useCohortSource,
  useLiveGwSource,
  useRankEstimates,
  useSeasonLine,
  useSnapshotSource,
  useSquadAlerts,
} from './use-live-rank-sources';
import { useLiveRankWhatIf } from './use-live-rank-what-if';

const { selectActiveEstimate } = liveRank;
const { computeLiveBattle } = liveBattle;

type RankEstimates = ReturnType<typeof useRankEstimates>;

export interface LiveRankHeroModel {
  heroLabel: string;
  heroRank: number | null;
  estimate: LiveRankEstimate | null;
  movementLabel: string | null;
  isSettled: boolean;
  currentGw: number | null;
  rankDetails: RankDetails | null;
  shouldShowPostSubs: boolean;
  isAutosubsApplied: boolean;
  targets: RankEstimates['targets'];
  sparkPoints: string | null;
  seasonLine: string | null;
  agoMs: number | null;
  isLoading: boolean;
  subsMode: SubsMode;
  onSubsModeChange: (mode: SubsMode) => void;
}

export interface LiveRankCohortModel {
  shouldShowCohortLoading: boolean;
  cohortRows: CohortTableRow[];
  cohortFallbackText: string;
}

function pitchFor(ready: LiveRankReady | null, bonusMap: Map<number, BonusPrediction>) {
  if (!ready) {
    return {
      formation: '4–4–2',
      pitchRows: [],
      bench: [],
      provisionalBonusTotal: 0,
      defconGwPoints: 0,
      playersPlayed: null,
    };
  }
  return {
    formation: deriveFormation(ready.picks, ready.bootstrap),
    pitchRows: rowsForFormation(ready, bonusMap),
    bench: benchPlayers(ready),
    provisionalBonusTotal: provisionalBonusTotalFor(ready.picks, bonusMap),
    defconGwPoints: defconGwPointsFor(ready),
    playersPlayed: playersPlayedFor(ready),
  };
}

function battleFor(
  ready: LiveRankReady | null,
  fixtures: FplFixture[] | undefined,
  bonusMap: Map<number, BonusPrediction>
) {
  return ready && fixtures
    ? computeLiveBattle({
        yourPicks: ready.picks,
        bootstrap: ready.bootstrap,
        liveGw: ready.liveGw,
        fixtures,
        bonusMap,
      })
    : null;
}

interface HeroStatusInput {
  snapshot: FplEntrySnapshot | undefined;
  estimates: RankEstimates;
  points: LiveRankPoints;
  isOverride: boolean;
}

function settledStateFor(snapshot: FplEntrySnapshot | undefined, currentGw: number | null) {
  // No estimate means the gameweek has finished and FPL has published the real
  // overall rank, so show that rather than an empty hero.
  const isGwFinished =
    snapshot?.bootstrap.events.find((e) => e.id === currentGw)?.finished === true;
  const settledRank = snapshot?.entry.summary_overall_rank ?? null;
  return { isGwFinished, settledRank };
}

interface HeroRankInput {
  estimate: LiveRankEstimate | null;
  rankDetails: RankDetails | null;
  shouldShowPostSubs: boolean;
  isGwFinished: boolean;
  settledRank: number | null;
}

function heroRankFor(input: HeroRankInput): number | null {
  const { estimate, rankDetails, shouldShowPostSubs, isGwFinished, settledRank } = input;
  return shouldShowPostSubs && rankDetails
    ? rankDetails.postSubsRank
    : (estimate?.liveRank ?? (isGwFinished ? settledRank : null));
}

function heroStatusFor({ snapshot, estimates, points, isOverride }: HeroStatusInput) {
  const { estimate, postSubsEstimate } = estimates;
  const { shouldShowPostSubs } = points;
  const currentGw = snapshot?.gw ?? null;
  const rankDetails = rankDetailsFor({ isOverride, estimate, postSubsEstimate, points });
  const { isGwFinished, settledRank } = settledStateFor(snapshot, currentGw);
  const heroRank = heroRankFor({
    estimate,
    rankDetails,
    shouldShowPostSubs,
    isGwFinished,
    settledRank,
  });
  const heroLabel = estimate === null && isGwFinished ? 'overall rank' : 'est. live rank';
  // A finished gameweek has a real rank and nothing left to estimate.
  const isSettled = estimate === null && isGwFinished;
  // The arrow follows the same side of the pre/post-subs toggle as the rank.
  const activeEstimate = selectActiveEstimate(estimate, postSubsEstimate, shouldShowPostSubs);
  const movementLabel = movementLabelFor(activeEstimate);
  return { currentGw, rankDetails, heroRank, heroLabel, isSettled, movementLabel };
}

function cohortFallbackTextFor(shouldShowCohortUnavailable: boolean): string {
  return shouldShowCohortUnavailable
    ? 'Cohort data unavailable'
    : 'Cohort comparison loads once your gameweek is active.';
}

function useLiveRankData(
  entryId: number,
  dataOverride: LiveRankDataOverride | undefined,
  estimates: RankEstimates
) {
  const snapshotSource = useSnapshotSource(entryId, dataOverride);
  const { snapshot } = snapshotSource;
  const currentGw = snapshot?.gw ?? null;
  const cohort = useCohortSource(currentGw, dataOverride);
  const { liveGw, fixtures } = useLiveGwSource(currentGw, dataOverride);
  const [subsMode, setSubsMode] = useState<SubsMode>('pre');
  const ready = toLiveRankReady(snapshot, liveGw);
  const points = derivePoints({
    ready,
    fixtures,
    bootstrap: snapshot?.bootstrap,
    currentGw,
    subsMode,
  });
  const whatIfProps = useLiveRankWhatIf({
    ready,
    livePoints: points.livePoints,
    avgEntryScore: points.avgEntryScore,
    bonusMap: points.bonusMap,
    rankForPoints: estimates.rankForPoints,
  });
  const isLoading = snapshotSource.isSnapshotLoading || liveGw === undefined;
  return {
    ...snapshotSource,
    cohort,
    liveGw,
    fixtures,
    subsMode,
    setSubsMode,
    ready,
    points,
    whatIfProps,
    isLoading,
  };
}

type LiveRankData = ReturnType<typeof useLiveRankData>;
type LiveRankPitch = ReturnType<typeof pitchFor>;

function cohortModelFor(
  data: LiveRankData,
  pitch: LiveRankPitch,
  captain: CaptainSummary
): LiveRankCohortModel {
  const { cohort, ready, points } = data;
  return {
    shouldShowCohortLoading: cohort.shouldShowCohortLoading,
    cohortRows: cohortRowsFor({
      aggregates: cohort.aggregates,
      isReady: ready !== null,
      livePoints: points.livePoints,
      playersPlayed: pitch.playersPlayed,
      captainPointsValue: captain.captainPointsValue,
    }),
    cohortFallbackText: cohortFallbackTextFor(cohort.shouldShowCohortUnavailable),
  };
}

function tilesFor(
  data: LiveRankData,
  pitch: LiveRankPitch,
  captain: CaptainSummary
): LiveRankTile[] {
  return buildTiles({
    isReady: data.ready !== null,
    points: data.points,
    entry: data.snapshot?.entry,
    aggregates: data.cohort.aggregates,
    benchPoints: pitch.bench.reduce((sum, p) => sum + (Number(p.badge) || 0), 0),
    captain,
    defconGwPoints: pitch.defconGwPoints,
    onWhatIf: data.whatIfProps.onWhatIf,
  });
}

function pitchPropsFor(
  data: LiveRankData,
  pitch: LiveRankPitch,
  currentGw: number | null
): LivePitchColumnProps {
  return {
    teamName: data.snapshot?.entry.name ?? '—',
    formation: pitch.formation,
    label: `Your Team · GW${currentGw ?? '—'}`,
    pitchRows: pitch.pitchRows,
    bench: pitch.bench,
    top10kPayload: data.cohort.aggregates?.tiers.top_10k,
    provisionalBonusTotal: pitch.provisionalBonusTotal,
    ...data.whatIfProps,
  };
}

interface HeroModelInput {
  entryId: number;
  dataOverride: LiveRankDataOverride | undefined;
  data: LiveRankData;
  estimates: RankEstimates;
}

function useHeroModel({
  entryId,
  dataOverride,
  data,
  estimates,
}: HeroModelInput): LiveRankHeroModel {
  const { snapshot, points } = data;
  const season = useSeasonLine(entryId, dataOverride);
  const agoMs = useAgoMs(dataOverride);
  const status = heroStatusFor({ snapshot, estimates, points, isOverride: !!dataOverride });
  return {
    ...status,
    ...season,
    estimate: estimates.estimate,
    targets: estimates.targets,
    shouldShowPostSubs: points.shouldShowPostSubs,
    isAutosubsApplied: points.isAutosubsApplied,
    agoMs,
    isLoading: data.isLoading,
    subsMode: data.subsMode,
    onSubsModeChange: data.setSubsMode,
  };
}

export function useLiveRankModel(entryId: number, dataOverride: LiveRankDataOverride | undefined) {
  const estimates = useRankEstimates(entryId, dataOverride);
  const data = useLiveRankData(entryId, dataOverride, estimates);
  const { snapshot, ready, points } = data;
  const hero = useHeroModel({ entryId, dataOverride, data, estimates });
  const toasts = useSquadAlerts(dataOverride, snapshot, data.liveGw);
  const pitch = pitchFor(ready, points.bonusMap);
  const captain = captainSummaryFor(ready);
  const pitchProps = pitchPropsFor(data, pitch, hero.currentGw);
  return {
    isSnapshotError: data.isSnapshotError,
    hasNoPicksYet: snapshot?.picks === null,
    isSnapshotLoading: data.isSnapshotLoading,
    teamName: pitchProps.teamName,
    currentGw: hero.currentGw,
    toasts,
    hero,
    tiles: tilesFor(data, pitch, captain),
    cohort: cohortModelFor(data, pitch, captain),
    pitchProps,
    battle: battleFor(ready, data.fixtures, points.bonusMap),
  };
}

export type LiveRankModel = ReturnType<typeof useLiveRankModel>;
