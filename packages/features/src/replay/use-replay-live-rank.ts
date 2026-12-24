import { useMemo } from 'react';

import {
  calculateLivePoints,
  estimateLiveRankSmart,
  predictBonusPoints,
  projectPostSubsPicks,
} from '@simplyfpl/fpl-client';
import type {
  EstimateLiveRankSmartOptions,
  LiveRankEstimate,
  RankForPoints,
} from '@simplyfpl/fpl-client';
import type {
  FplEntrySnapshot,
  FplFixture,
  FplLiveElement,
  FplLiveGameweek,
} from '@simplyfpl/types';

import { gwProgress } from './replay-clock';
import type { ReplayClockState } from './replay-clock';
import { replayFieldAt } from './replay-field';
import type { ReplayBundle, ReplayGameweekFile } from './types';

export interface ReplayLiveRankData {
  snapshot: FplEntrySnapshot | undefined;
  snapshotLoading: boolean;
  snapshotError: boolean;
  liveGw: FplLiveGameweek | undefined;
  fixtures: FplFixture[] | undefined;
  estimate: LiveRankEstimate | null;
  /** The same estimate with automatic substitutions applied. */
  postSubsEstimate: LiveRankEstimate | null;
  /** The same estimator for any score, so What if? prices a change like the ranks. */
  rankForPoints: RankForPoints | null;
  agoMs: number | null;
  isReplay: true;
  replayProgress: number;
  replayLabel: string;
}

const MATCH_MINUTES = 90;

function interpolateExplain(final: FplLiveElement, progress: number): FplLiveElement['explain'] {
  return final.explain.map((explanation) => {
    const stats = explanation.stats.map((stat) =>
      stat.identifier === 'minutes' ? { ...stat, value: Math.floor(stat.value * progress) } : stat
    );
    // The public replay bundle omits explanation stats. Every fixture runs on
    // the same replay clock, so a fixture's minutes are the player's total
    // capped at one match. A double gameweek total never spills into one fixture.
    if (!stats.some((stat) => stat.identifier === 'minutes')) {
      stats.push({
        identifier: 'minutes',
        points: 0,
        value: Math.floor(Math.min(final.stats.minutes, MATCH_MINUTES) * progress),
      });
    }
    return { ...explanation, stats };
  });
}

/**
 * Linearly interpolate a single live element from "kickoff" (all zeros) to
 * its captured final values at progress 1. Bonus points are only awarded at
 * the end of the GW so we hold them at 0 until the final 10% of the GW.
 */
function interpolateLiveElement(final: FplLiveElement, progress: number): FplLiveElement {
  const isBonusVisible = progress >= 0.9;
  return {
    id: final.id,
    stats: {
      minutes: Math.round(final.stats.minutes * progress),
      goals_scored: Math.round(final.stats.goals_scored * progress),
      assists: Math.round(final.stats.assists * progress),
      clean_sheets: progress >= 0.95 ? final.stats.clean_sheets : 0,
      goals_conceded: Math.round(final.stats.goals_conceded * progress),
      yellow_cards: Math.round(final.stats.yellow_cards * progress),
      red_cards: Math.round(final.stats.red_cards * progress),
      saves: Math.round(final.stats.saves * progress),
      bonus: isBonusVisible ? final.stats.bonus : 0,
      bps: Math.round(final.stats.bps * progress),
      total_points: Math.round(
        final.stats.total_points * progress + (isBonusVisible ? 0 : -final.stats.bonus * progress)
      ),
      clearances_blocks_interceptions: Math.round(
        (final.stats.clearances_blocks_interceptions ?? 0) * progress
      ),
      tackles: Math.round((final.stats.tackles ?? 0) * progress),
    },
    explain: interpolateExplain(final, progress),
  };
}

/** From here on the replay shows a gameweek's final figures. */
const FULL_TIME_PROGRESS = 0.999;

function interpolateLiveGw(final: FplLiveGameweek, progress: number): FplLiveGameweek {
  if (progress >= FULL_TIME_PROGRESS) return final;
  if (progress <= 0) return { elements: [] };
  return {
    elements: final.elements
      .filter((el) => el.stats.minutes > 0 || el.stats.total_points !== 0)
      .map((el) => interpolateLiveElement(el, progress)),
  };
}

/**
 * The bundle's fixtures carry each player's full-time BPS for that match. Run
 * it on the replay clock with the same rounding as a live element's BPS, so the
 * projected bonus ranks what a match has produced so far, never its final figures.
 */
function interpolateFixtureStats(f: FplFixture, progress: number): Pick<FplFixture, 'stats'> {
  if (!f.stats) return {};
  return {
    stats: f.stats.map((stat) => {
      if (stat.identifier !== 'bps') return stat;
      return {
        ...stat,
        h: stat.h.map((entry) => ({ ...entry, value: Math.round(entry.value * progress) })),
        a: stat.a.map((entry) => ({ ...entry, value: Math.round(entry.value * progress) })),
      };
    }),
  };
}

function interpolateFixtures(fixtures: FplFixture[], progress: number): FplFixture[] {
  const isFinished = progress >= 0.95;
  const hasStarted = progress > 0.02;
  return fixtures.map((f) => ({
    ...f,
    ...interpolateFixtureStats(f, progress),
    started: hasStarted && (f.started ?? false),
    finished: isFinished && f.finished,
    finished_provisional: isFinished && (f.finished_provisional ?? f.finished),
    team_h_score: isFinished ? f.team_h_score : null,
    team_a_score: isFinished ? f.team_a_score : null,
  }));
}

export interface BuildReplayInput {
  bundle: ReplayBundle;
  clock: ReplayClockState;
}

interface SyntheticSnapshotInput {
  bundle: ReplayBundle;
  gwFile: ReplayGameweekFile;
  preGwRank: number;
  preGwTotalPoints: number;
  gw: number;
}

function buildSyntheticSnapshot(input: SyntheticSnapshotInput): FplEntrySnapshot {
  const { bundle, gwFile, preGwRank, preGwTotalPoints, gw } = input;
  return {
    bootstrap: bundle.bootstrap,
    entry: {
      ...bundle.manifest.entry,
      summary_overall_rank: preGwRank,
      summary_overall_points: preGwTotalPoints,
      summary_event_points: gwFile.history?.points ?? 0,
      summary_event_rank: null,
    },
    picks: gwFile.picks,
    gw,
    picksAvailable: true,
  };
}

interface PreGwState {
  preGwRank: number;
  preGwTotalPoints: number;
}

/**
 * Look up the pre-gameweek baseline from the manifest's per-GW history
 * snapshot. For GW1 there is no prior row, so we fall back to a 1M default
 * rank (only used until real data arrives).
 */
function preGwState(bundle: ReplayBundle, gw: number): PreGwState {
  if (gw <= 1) {
    return { preGwRank: 1_000_000, preGwTotalPoints: 0 };
  }
  const prior = bundle.manifest.ranksByGw[String(gw - 1)];
  if (!prior) {
    return { preGwRank: 1_000_000, preGwTotalPoints: 0 };
  }
  return { preGwRank: prior.overall_rank, preGwTotalPoints: prior.total_points };
}

function loadingReplayData(clock: ReplayClockState): ReplayLiveRankData {
  return {
    snapshot: undefined,
    snapshotLoading: true,
    snapshotError: false,
    liveGw: undefined,
    fixtures: undefined,
    estimate: null,
    postSubsEstimate: null,
    rankForPoints: null,
    agoMs: null,
    isReplay: true,
    replayProgress: gwProgress(clock),
    replayLabel: `GW${clock.gw}`,
  };
}

interface ReplayRankEstimates {
  preGwRank: number;
  estimate: LiveRankEstimate | null;
  postSubsEstimate: LiveRankEstimate | null;
  rankForPoints: RankForPoints | null;
}

interface ReplayRankInput {
  bundle: ReplayBundle;
  gw: number;
  progress: number;
  livePoints: number;
  postSubsPoints: number;
}

/**
 * The live app's estimator, run against the bundle's synthetic field. It
 * finishes each gameweek on the rank the bundle settled, so the next gameweek
 * starts where this one ended. Older bundles have no field and get the flat
 * estimate.
 */
function replayRankEstimates(input: ReplayRankInput): ReplayRankEstimates {
  const { bundle, gw, progress } = input;
  const avgEntryScore = bundle.bootstrap.events.find((e) => e.id === gw)?.average_entry_score ?? 0;
  const field = replayFieldAt({
    manifest: bundle.manifest,
    gw,
    progress: progress >= FULL_TIME_PROGRESS ? 1 : progress,
    gwAverage: avgEntryScore,
  });
  const preGwRank = field?.preGwRank ?? preGwState(bundle, gw).preGwRank;
  const options: EstimateLiveRankSmartOptions = field
    ? { curve: field.curve, preGwTotal: field.preGwTotal }
    : {};
  const avgSoFar = field?.fieldAverage ?? avgEntryScore;
  const estimateFor = (points: number): LiveRankEstimate | null =>
    preGwRank > 0
      ? estimateLiveRankSmart(
          { gw, preGwRank, livePoints: points, avgEntryScore: avgSoFar },
          options
        )
      : null;
  return {
    preGwRank,
    estimate: estimateFor(input.livePoints),
    postSubsEstimate: estimateFor(input.postSubsPoints),
    rankForPoints: preGwRank > 0 ? estimateFor : null,
  };
}

export function buildReplayLiveRankData(input: BuildReplayInput): ReplayLiveRankData {
  const { bundle, clock } = input;
  const gwFile = bundle.byGw.get(clock.gw);
  if (!gwFile) return loadingReplayData(clock);

  const progress = gwProgress(clock);
  const liveGw = interpolateLiveGw(gwFile.live, progress);
  const fixtures = interpolateFixtures(gwFile.fixtures, progress);

  const bonusMap = predictBonusPoints(liveGw, fixtures, bundle.bootstrap);
  const livePoints = calculateLivePoints(gwFile.picks, liveGw, bonusMap);
  const postSubsPoints = calculateLivePoints(
    projectPostSubsPicks({ picks: gwFile.picks, liveGw, bootstrap: bundle.bootstrap, fixtures }),
    liveGw,
    bonusMap
  );
  const ranks = replayRankEstimates({ bundle, gw: clock.gw, progress, livePoints, postSubsPoints });

  const snapshot = buildSyntheticSnapshot({
    bundle,
    gwFile,
    preGwRank: ranks.preGwRank,
    preGwTotalPoints: preGwState(bundle, clock.gw).preGwTotalPoints,
    gw: clock.gw,
  });

  return {
    snapshot,
    snapshotLoading: false,
    snapshotError: false,
    liveGw,
    fixtures,
    estimate: ranks.estimate,
    postSubsEstimate: ranks.postSubsEstimate,
    rankForPoints: ranks.rankForPoints,
    agoMs: 0,
    isReplay: true,
    replayProgress: progress,
    replayLabel: `GW${clock.gw} · ${(progress * 100).toFixed(0)}%`,
  };
}

export interface UseReplayLiveRankInput {
  bundle: ReplayBundle | undefined;
  clock: ReplayClockState;
}

export function useReplayLiveRank(input: UseReplayLiveRankInput): ReplayLiveRankData {
  const bundle = input.bundle;
  const clock = input.clock;
  return useMemo<ReplayLiveRankData>(() => {
    if (!bundle) return loadingReplayData(clock);
    return buildReplayLiveRankData({ bundle, clock });
  }, [bundle, clock]);
}

export { interpolateLiveElement, interpolateLiveGw, interpolateFixtures };

// Re-export the FplBootstrapStatic alias to keep the test surface explicit.
