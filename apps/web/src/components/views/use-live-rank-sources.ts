'use client';

import { liveRank } from '@simplyfpl/features';
import { seasonSparklinePoints } from '@simplyfpl/fpl-client';
import type { LiveRankEstimate, RankForPoints } from '@simplyfpl/fpl-client';
import { t } from '@simplyfpl/i18n';
import type { FplEntrySnapshot, LiveSquadEvent } from '@simplyfpl/types';

import { useBackgroundEventAlerts } from '@/hooks/use-background-event-alerts';
import { buildEventNotification } from '@/lib/event-notifications';
import { useCohortAggregates } from '@/queries/cohort-aggregates';
import { useEntrySnapshot, useFixtures } from '@/queries/fpl';

import { describeSeason, EVENT_LABEL_KEY, eventDetail } from './live-rank-copy';
import type { LiveRankDataOverride } from './live-rank-types';

const { useLiveAgoMs, useLiveRankEstimate, useLiveSnapshot, useLiveSquadEvents, useSeasonStory } =
  liveRank;

type RankTargets = ReturnType<typeof useLiveRankEstimate>['targets'];

export function useSnapshotSource(entryId: number, dataOverride: LiveRankDataOverride | undefined) {
  const queryEntryId = dataOverride ? null : entryId;
  const liveSnapshotQuery = useEntrySnapshot(queryEntryId);
  if (dataOverride) {
    return {
      snapshot: dataOverride.snapshot,
      isSnapshotLoading: dataOverride.snapshotLoading,
      isSnapshotError: dataOverride.snapshotError,
    };
  }
  return {
    snapshot: liveSnapshotQuery.data,
    isSnapshotLoading: liveSnapshotQuery.isLoading,
    isSnapshotError: liveSnapshotQuery.isError,
  };
}

export function useCohortSource(
  currentGw: number | null,
  dataOverride: LiveRankDataOverride | undefined
) {
  const cohortGw = dataOverride ? null : currentGw;
  const {
    data: liveAggregates,
    isLoading: isCohortLoading,
    isUnavailable: isCohortUnavailable,
  } = useCohortAggregates(cohortGw);
  if (dataOverride) {
    return {
      aggregates: dataOverride.aggregates,
      shouldShowCohortLoading: false,
      shouldShowCohortUnavailable: false,
    };
  }
  return {
    aggregates: liveAggregates,
    shouldShowCohortLoading: isCohortLoading,
    shouldShowCohortUnavailable: isCohortUnavailable,
  };
}

export function useLiveGwSource(
  currentGw: number | null,
  dataOverride: LiveRankDataOverride | undefined
) {
  const liveGwQuery = useLiveSnapshot(dataOverride ? null : currentGw);
  const fixturesQuery = useFixtures(dataOverride ? null : currentGw);
  if (dataOverride) {
    return { liveGw: dataOverride.liveGw, fixtures: dataOverride.fixtures };
  }
  return { liveGw: liveGwQuery.data, fixtures: fixturesQuery.data };
}

interface RankEstimates {
  estimate: LiveRankEstimate | null;
  postSubsEstimate: LiveRankEstimate | null;
  targets: RankTargets;
  /** The same estimator for any score. Null until it has what it needs; What if? then uses the flat model. */
  rankForPoints: RankForPoints | null;
}

export function useRankEstimates(
  entryId: number,
  dataOverride: LiveRankDataOverride | undefined
): RankEstimates {
  const liveEstimate = useLiveRankEstimate(dataOverride ? null : entryId);
  if (dataOverride) {
    return {
      estimate: dataOverride.estimate,
      targets: null,
      postSubsEstimate: dataOverride.postSubsEstimate,
      rankForPoints: dataOverride.rankForPoints ?? null,
    };
  }
  const estimate = liveEstimate.estimate;
  const targets = liveEstimate.targets;
  // Pre-subs and post-subs ranks come from the same model as the hero figure.
  // They used to be worked out separately with the flat model and FPL's raw
  // average, which is zero until a gameweek settles, so the two numbers on one
  // screen were not comparable, and they were still shown after full time.
  // Replay hands over its own pair, worked out the same way.
  const postSubsEstimate = liveEstimate.postSubsEstimate;
  return { estimate, targets, postSubsEstimate, rankForPoints: liveEstimate.rankForPoints };
}

export function useSeasonLine(entryId: number, dataOverride: LiveRankDataOverride | undefined) {
  // Null until FPL's curve has loaded. Without it there is nothing to invert,
  // so the line is hidden rather than showing a guessed target.
  // The manager's settled season. The chart under the rank used to be a
  // hardcoded rising line shown to every user.
  const { story } = useSeasonStory(dataOverride ? null : entryId);
  const sparkPoints = story
    ? seasonSparklinePoints(story.trajectory, { width: 400, height: 40 })
    : null;
  const seasonLine = story ? describeSeason(story) : null;
  return { sparkPoints, seasonLine };
}

export function useAgoMs(dataOverride: LiveRankDataOverride | undefined): number | null {
  const liveAgoMs = useLiveAgoMs();
  return dataOverride ? dataOverride.agoMs : liveAgoMs;
}

export function useSquadAlerts(
  dataOverride: LiveRankDataOverride | undefined,
  snapshot: FplEntrySnapshot | undefined,
  liveGw: ReturnType<typeof useLiveGwSource>['liveGw']
) {
  // Alerts for what just happened to this squad: a goal, bonus, a card.
  const eventAlerts = useBackgroundEventAlerts();
  const notifyEvents = eventAlerts.notify;
  const handleDetected = (detected: LiveSquadEvent[]) => {
    notifyEvents(
      detected.map((event) =>
        buildEventNotification(event, t(EVENT_LABEL_KEY[event.kind]), eventDetail(event))
      )
    );
  };
  const { events: squadEvents, log: squadLog } = useLiveSquadEvents({
    picks: dataOverride ? null : snapshot?.picks,
    liveGw: dataOverride ? undefined : liveGw,
    bootstrap: dataOverride ? undefined : snapshot?.bootstrap,
    onDetected: handleDetected,
  });
  return { eventAlerts, squadEvents, squadLog };
}
