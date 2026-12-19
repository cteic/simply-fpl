'use client';

import { useState } from 'react';

import { replay } from '@simplyfpl/features';
import { Text, YStack } from '@simplyfpl/ui';

import { LiveRankRealView } from './live-rank-real-view';
import { ReplayControls } from './replay-controls';

const {
  useReplayBootstrap,
  useReplayClock,
  useReplayGameweeks,
  useReplayLiveRank,
  useReplayManifest,
} = replay;
type ReplayBundle = replay.ReplayBundle;
type ReplaySpeed = replay.ReplaySpeed;

const BASE_PATH = '/replay/2025-26';

function gameweekRange(gameweeks: number[] | undefined) {
  const totalGameweeks = gameweeks?.length ?? 38;
  const endGw = gameweeks?.[gameweeks.length - 1] ?? 38;
  return { totalGameweeks, endGw };
}

function toDataOverride(replayData: ReturnType<typeof useReplayLiveRank>) {
  return {
    snapshot: replayData.snapshot,
    snapshotLoading: replayData.snapshotLoading,
    snapshotError: replayData.snapshotError,
    liveGw: replayData.liveGw,
    fixtures: replayData.fixtures,
    estimate: replayData.estimate,
    postSubsEstimate: replayData.postSubsEstimate,
    rankForPoints: replayData.rankForPoints,
    agoMs: replayData.agoMs,
    replayBanner: replayData.replayLabel,
  };
}

function useReplayBundle() {
  const {
    manifest,
    isLoading: isManifestLoading,
    error: manifestError,
  } = useReplayManifest(BASE_PATH);
  const { bootstrap, isLoading: isBootstrapLoading } = useReplayBootstrap(BASE_PATH);
  const { byGw, loadedCount, totalCount } = useReplayGameweeks(manifest?.gameweeks, BASE_PATH);

  const bundle: ReplayBundle | undefined =
    !manifest || !bootstrap || byGw.size === 0 ? undefined : { manifest, bootstrap, byGw };

  return {
    manifest,
    manifestError,
    isLoading: isManifestLoading || isBootstrapLoading,
    bundle,
    loadedCount,
    totalCount,
  };
}

function useReplaySession() {
  const { manifest, manifestError, isLoading, bundle, loadedCount, totalCount } = useReplayBundle();

  const [startGw, setStartGw] = useState<number>(1);
  const [hasStarted, setHasStarted] = useState(false);

  const { totalGameweeks, endGw } = gameweekRange(manifest?.gameweeks);

  const initialSpeed: ReplaySpeed = 1;
  const { state, play, pause, seek, setSpeed } = useReplayClock({
    startGw,
    endGw,
    speed: initialSpeed,
  });

  const replayData = useReplayLiveRank({ bundle, clock: state });

  const dataOverride = toDataOverride(replayData);

  function handlePlay() {
    setHasStarted(true);
    play();
  }

  function handleRestart() {
    seek(startGw);
    play();
    setHasStarted(true);
  }

  function handleSeek(gw: number) {
    setStartGw(gw);
    seek(gw);
  }

  return {
    manifestError,
    isLoading,
    bundle,
    loadedCount,
    totalCount,
    totalGameweeks,
    hasStarted,
    state,
    pause,
    setSpeed,
    replayLabel: replayData.replayLabel,
    dataOverride,
    handlePlay,
    handleRestart,
    handleSeek,
  };
}

function ReplayIntro({ replayLabel, hasStarted }: { replayLabel: string; hasStarted: boolean }) {
  return (
    <>
      <Text
        fontFamily="mono"
        fontSize={11}
        color="colorMuted"
        marginBottom={8}
        data-testid="replay-progress-label"
      >
        {replayLabel}
      </Text>
      {!hasStarted ? (
        <Text fontFamily="body" fontSize={12.5} color="colorMuted" marginBottom={12}>
          Press Play to replay the 2025–26 season. Default 1 gameweek per minute — switch to 60x for
          a full season in 38 seconds.
        </Text>
      ) : null}
    </>
  );
}

export function ReplayView() {
  const session = useReplaySession();
  const { manifestError, bundle, loadedCount, totalCount } = session;

  if (manifestError) {
    return (
      <YStack padding={32}>
        <Text fontFamily="body" fontSize={14} color="negative">
          Failed to load replay bundle: {manifestError.message}
        </Text>
      </YStack>
    );
  }

  if (session.isLoading || !bundle) {
    return (
      <YStack padding={32}>
        <Text fontFamily="body" fontSize={13} color="colorMuted">
          Loading replay bundle ({loadedCount}/{totalCount} GWs)…
        </Text>
      </YStack>
    );
  }

  return (
    <YStack data-testid="replay-view" paddingHorizontal="28px sm:12px" paddingTop={20}>
      <ReplayControls
        state={session.state}
        totalGameweeks={session.totalGameweeks}
        loadedGameweeks={loadedCount}
        onPlay={session.handlePlay}
        onPause={session.pause}
        onRestart={session.handleRestart}
        onSetSpeed={session.setSpeed}
        onSeek={session.handleSeek}
      />
      <ReplayIntro replayLabel={session.replayLabel} hasStarted={session.hasStarted} />
      <LiveRankRealView entryId={bundle.manifest.entryId} dataOverride={session.dataOverride} />
    </YStack>
  );
}
