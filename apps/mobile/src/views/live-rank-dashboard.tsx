import { useEffect, useState } from 'react';

import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useThemeName } from 'tamagui';

import { liveRank } from '@simplyfpl/features';
import { seasonSparklinePoints } from '@simplyfpl/fpl-client';
import { FNote, TeamPill, Text, XStack, YStack } from '@simplyfpl/ui';

import { SPARKLINE_HEIGHT, SPARKLINE_WIDTH } from '@/components/rank-sparkline';
import { Screen } from '@/components/screen';
import { useCohortAggregates } from '@/queries/cohort-aggregates';
import { useEntrySnapshot, useFixtures, useLiveGameweek } from '@/queries/fpl';
import { describeSeason, HeroCard } from '@/views/live-rank-hero';
import type { SubsMode } from '@/views/live-rank-hero';
import { benchPlayers, deriveFormation, rowsForFormation } from '@/views/live-rank-pitch-data';
import {
  BattleSection,
  CohortSection,
  LiveEventToasts,
  LivePitch,
  StatTiles,
} from '@/views/live-rank-sections';
import {
  captainSummary,
  computePoints,
  defconGwPoints,
  describeHero,
  playersPlayed,
  provisionalBonusTotal,
  toReadyInputs,
} from '@/views/live-rank-summary';
import type { ReadyInputs } from '@/views/live-rank-summary';
import { buildCohortRows, buildTiles, gwSubLabel } from '@/views/live-rank-tiles';
import { TouchlineHome } from '@/views/touchline-home';

const {
  selectActiveEstimate,
  useLiveAgoMs,
  useLiveRankEstimate,
  useLiveSquadEvents,
  useSeasonStory,
  setLiveLastUpdate,
} = liveRank;

interface LiveRankDashboardProps {
  entryId: number;
  onChangeTeam: () => void;
}

function useLiveRankSources(entryId: number) {
  const { data: snapshot, isLoading: isSnapshotLoading, isError } = useEntrySnapshot(entryId);
  const bootstrap = snapshot?.bootstrap;
  const entry = snapshot?.entry;
  const picks = snapshot?.picks;
  const currentGw = snapshot?.gw ?? null;
  const { data: liveGw, dataUpdatedAt: liveGwUpdatedAt } = useLiveGameweek(currentGw);
  const { data: fixtures } = useFixtures(currentGw);
  const aggregates = useCohortAggregates(currentGw);
  // targets is null until FPL's curve has loaded. Without it there is nothing
  // to invert, so the line is hidden rather than showing a guessed target.
  const { estimate, postSubsEstimate, targets } = useLiveRankEstimate(entryId);
  const agoMs = useLiveAgoMs();
  const { story } = useSeasonStory(entryId);
  const { events: squadEvents } = useLiveSquadEvents({ picks, liveGw, bootstrap });

  useEffect(() => {
    if (liveGwUpdatedAt) setLiveLastUpdate(liveGwUpdatedAt);
  }, [liveGwUpdatedAt]);

  return {
    isError,
    isLoading: isSnapshotLoading || liveGw === undefined,
    bootstrap,
    entry,
    picks,
    currentGw,
    liveGw,
    fixtures,
    aggregates,
    estimate,
    postSubsEstimate,
    targets,
    agoMs,
    story,
    squadEvents,
  };
}

type LiveRankSources = ReturnType<typeof useLiveRankSources>;

function pitchData(
  sources: LiveRankSources,
  bonusMap: Parameters<typeof rowsForFormation>[1],
  originalPicks?: LiveRankSources['picks']
) {
  const { picks, bootstrap, liveGw } = sources;
  const inputs = picks && bootstrap && liveGw ? { picks, bootstrap, liveGw } : null;
  return {
    formation: picks && bootstrap ? deriveFormation(picks, bootstrap) : '4–4–2',
    pitchRows: inputs ? rowsForFormation(inputs, bonusMap, originalPicks ?? undefined) : [],
    bench: inputs ? benchPlayers(inputs) : [],
  };
}

function isGameweekFinished(sources: LiveRankSources): boolean {
  return sources.bootstrap?.events.find((e) => e.id === sources.currentGw)?.finished === true;
}

interface PointsView {
  isReady: boolean;
  livePoints: number;
  postSubsPoints: number;
  hasAutosubs: boolean;
  isShowingPostSubs: boolean;
  isGwFinished: boolean;
  benchPoints: number;
}

function deriveHero(sources: LiveRankSources, points: PointsView) {
  const { entry, estimate, postSubsEstimate } = sources;
  const { isGwFinished, hasAutosubs, isShowingPostSubs } = points;
  // One estimate drives the rank, the arrow and the status line. Reading the
  // rank from post-subs and the movement from pre-subs could show an improved
  // rank beside a down arrow.
  const activeEstimate = selectActiveEstimate(estimate, postSubsEstimate, isShowingPostSubs);
  return describeHero({
    estimate,
    postSubsEstimate,
    activeEstimate,
    isGwFinished,
    settledRank: entry?.summary_overall_rank ?? null,
    hasAutosubs,
    isShowingPostSubs,
  });
}

function deriveTiles(sources: LiveRankSources, points: PointsView, ready: ReadyInputs | null) {
  const { entry, aggregates } = sources;
  const { isReady, livePoints, postSubsPoints, isShowingPostSubs, benchPoints } = points;
  const captain = captainSummary(ready);
  const tiles = buildTiles({
    isReady,
    displayedPoints: isShowingPostSubs ? postSubsPoints : livePoints,
    gwSub: gwSubLabel(points),
    totalPoints: entry?.summary_overall_points,
    benchPoints,
    overallAvg: aggregates?.tiers.overall?.avg_event_points,
    top10kAvg: aggregates?.tiers.top_10k?.avg_event_points,
    livePoints,
    captainName: captain.captainName,
    captainSub: captain.captainSub,
    defconPoints: defconGwPoints(ready),
  });
  const cohortRows = buildCohortRows({
    aggregates,
    isReady,
    livePoints,
    playersPlayed: playersPlayed(ready),
    captainPointsValue: captain.captainPointsValue,
  });
  return { tiles, cohortRows };
}

function teamDetails(entry: LiveRankSources['entry']) {
  return {
    preGwRank: entry?.summary_overall_rank ?? 0,
    teamName: entry?.name ?? '—',
    league: entry?.leagues?.classic.find((league) => league.league_type !== 's'),
  };
}

function deriveLiveRankView(sources: LiveRankSources, subsMode: SubsMode, isTouchline: boolean) {
  const { entry, fixtures } = sources;
  const ready = toReadyInputs(sources);
  const { bonusMap, battle, livePoints, postSubsPoints, projectedPicks } = computePoints(
    ready,
    fixtures
  );
  const hasAutosubs = postSubsPoints !== livePoints;
  const isShowingPostSubs = hasAutosubs && subsMode === 'post';
  const shouldProject = isTouchline && isShowingPostSubs && projectedPicks !== null;
  const pitch = shouldProject
    ? pitchData({ ...sources, picks: projectedPicks }, bonusMap, sources.picks)
    : pitchData(sources, bonusMap);
  const displayedSquad = shouldProject && ready ? { ...ready, picks: projectedPicks } : ready;
  const points: PointsView = {
    isReady: ready !== null,
    livePoints,
    postSubsPoints,
    hasAutosubs,
    isShowingPostSubs,
    // No estimate means the gameweek has finished and FPL has published the real
    // overall rank, so show that rather than an empty hero.
    isGwFinished: isGameweekFinished(sources),
    benchPoints: pitch.bench.reduce((sum, p) => sum + (Number(p.badge) || 0), 0),
  };

  return {
    ...deriveHero(sources, points),
    ...deriveTiles(sources, points, ready),
    ...pitch,
    isReady: points.isReady,
    battle,
    hasAutosubs,
    ...teamDetails(entry),
    provisionalBonusTotal: provisionalBonusTotal(displayedSquad, bonusMap),
    displayedPoints: points.isShowingPostSubs ? postSubsPoints : livePoints,
  };
}

function LoadError({ onChangeTeam }: { onChangeTeam: () => void }) {
  return (
    <Screen testID="screen-home">
      <Text fontFamily="body" fontSize={14} color="danger" marginTop={40}>
        Couldn't load this team. Check the team ID and try again.
      </Text>
      <Text onPress={onChangeTeam} fontFamily="body" fontSize={13} color="brand" marginTop={12}>
        Search again →
      </Text>
    </Screen>
  );
}

function DashboardFooter({ onChangeTeam }: { onChangeTeam: () => void }) {
  return (
    <>
      <XStack justifyContent="center">
        <Text fontFamily="body" fontSize={12} color="colorSubtle">
          Not your team?{' '}
          <Text onPress={onChangeTeam} color="color" fontSize={12} fontFamily="body">
            Search again →
          </Text>
        </Text>
      </XStack>

      <FNote>
        Data via Fantasy Premier League API · Live values refresh every 60s while gameweeks are
        active.
      </FNote>
    </>
  );
}

function seasonDetails(sources: LiveRankSources) {
  const { story } = sources;
  const sparkPoints = story
    ? seasonSparklinePoints(story.trajectory, {
        width: SPARKLINE_WIDTH,
        height: SPARKLINE_HEIGHT,
      })
    : null;
  const seasonLine = story ? describeSeason(story) : null;
  return { sparkPoints, seasonLine };
}

export function LiveRankDashboard({ entryId, onChangeTeam }: LiveRankDashboardProps) {
  const isTouchline = useThemeName() === 'touchline';
  const sources = useLiveRankSources(entryId);
  const insets = useSafeAreaInsets();
  const [subsMode, setSubsMode] = useState<SubsMode>('pre');

  if (sources.isError) {
    return <LoadError onChangeTeam={onChangeTeam} />;
  }

  const view = deriveLiveRankView(sources, subsMode, isTouchline);
  const hero = {
    ...view,
    entryId,
    onChangeTeam,
    subsMode,
    onChangeSubsMode: setSubsMode,
    currentGw: sources.currentGw,
    isLoading: sources.isLoading,
    agoMs: sources.agoMs,
    targets: sources.targets,
    ...seasonDetails(sources),
  };

  return (
    <YStack flex={1}>
      <Screen
        testID="screen-home"
        topInset
        headerAction={<TeamPill teamId={entryId} onPress={onChangeTeam} />}
      >
        {isTouchline ? (
          <TouchlineHome {...hero} event={sources.squadEvents[0]} />
        ) : (
          <HeroCard {...hero} />
        )}
        <StatTiles tiles={view.tiles} />
        {isTouchline ? null : <LivePitch {...view} currentGw={sources.currentGw} />}
        <CohortSection rows={view.cohortRows} />
        <BattleSection battle={view.battle} />
        <DashboardFooter onChangeTeam={onChangeTeam} />
      </Screen>
      <LiveEventToasts events={sources.squadEvents} top={insets.top + 6} />
    </YStack>
  );
}
