'use client';

import { useEffect, useMemo, useState } from 'react';

import { useParams, useRouter } from 'next/navigation';

import { auth, leagues as leagueFeatures, rivals, subscriptions } from '@simplyfpl/features';
import { getCurrentGameweek } from '@simplyfpl/fpl-client';
import { t } from '@simplyfpl/i18n';
import type { FplEntryGameweekPicks, FplLeagueStanding } from '@simplyfpl/types';
import { Button, Card, PageHeader, PageShell, Text, XStack, YStack } from '@simplyfpl/ui';

import { useBootstrap, useClassicLeague, useEntryPicks, useLiveGameweek } from '@/queries/fpl';

import { RivalsBoardSection } from './rivals-board-section';

const {
  selectRivalEntryIds,
  useRivalPicks,
  windowSizeToSelectOptions,
  useRivalsWindowSize,
  getVisibleLeagues,
  WINDOW_OPTIONS,
} = rivals;
const { useTier } = subscriptions;
const { useTrackedLeagues } = leagueFeatures;
const { useAuth } = auth;

const STORAGE_KEY = 'simplyfpl:lastEntryId';

function parseLeagueId(raw: string | string[] | undefined): number | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== 'string') return null;
  const parsed = parseInt(value, 10);
  if (Number.isNaN(parsed) || parsed <= 0) return null;
  return parsed;
}

export function RivalsView() {
  const params = useParams();
  const leagueId = parseLeagueId(params?.leagueId);
  const [entryId, setEntryId] = useState<number | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    const id = saved ? Number(saved) : NaN;
    if (Number.isInteger(id) && id > 0) setEntryId(id);
    setIsHydrated(true);
  }, []);

  if (leagueId === null) {
    return (
      <PageShell>
        <PageHeader title={t('rivals.title')} meta={t('rivals.meta_invalid_id')} />
        <Text fontFamily="body" fontSize={13} color="colorMuted">
          {t('rivals.invalid_id_body')}
        </Text>
      </PageShell>
    );
  }

  if (!isHydrated) {
    return (
      <PageShell>
        <PageHeader title={t('rivals.title')} meta={t('common.loading')} />
      </PageShell>
    );
  }

  if (entryId === null) {
    return <NoTeamView />;
  }

  return <RivalsInner leagueId={leagueId} userEntryId={entryId} />;
}

function NoTeamView() {
  return (
    <PageShell>
      <PageHeader title={t('rivals.title')} meta={t('rivals.meta_no_team')} />
      <Card paddingHorizontal={20} paddingVertical={20}>
        <YStack gap={10}>
          <Text fontFamily="body" fontSize={13} color="colorMuted">
            {t('rivals.no_team_body')}
          </Text>
          <XStack>
            <Button
              tone="primary"
              size="md"
              onPress={() => {
                window.location.href = '/';
              }}
            >
              {t('common.cta_enter_team_id')}
            </Button>
          </XStack>
        </YStack>
      </Card>
    </PageShell>
  );
}

interface RivalsInnerProps {
  leagueId: number;
  userEntryId: number;
}

function useLeagueSelection() {
  const router = useRouter();
  const { isPro } = useTier();
  const { user } = useAuth();
  const { leagues: allLeagues } = useTrackedLeagues();
  const visibleLeagues = useMemo(() => getVisibleLeagues(allLeagues, isPro), [allLeagues, isPro]);
  const hasHiddenLeagues = !isPro && allLeagues.length > 1;
  const [windowSize, setWindowSize] = useRivalsWindowSize(user?.id ?? null, isPro);

  function handleLeagueSelect(id: number) {
    router.push(`/rivals/${String(id)}`);
  }

  function handleWindowSizeChange(size: number) {
    const coerced = size as (typeof WINDOW_OPTIONS)[number];
    setWindowSize(coerced);
  }

  return {
    isPro,
    visibleLeagueIds: visibleLeagues.map((l) => l.league_id),
    hasHiddenLeagues,
    windowSize,
    windowOptions: WINDOW_OPTIONS,
    onWindowSizeChange: handleWindowSizeChange,
    onLeagueSelect: handleLeagueSelect,
  };
}

type RivalsWindowSize = ReturnType<typeof useRivalsWindowSize>[0];

function useRivalsLeagueData(leagueId: number, userEntryId: number, windowSize: RivalsWindowSize) {
  const {
    data: league,
    isLoading: isLeagueLoading,
    error: leagueError,
  } = useClassicLeague(leagueId);
  const { data: bootstrap } = useBootstrap();
  const currentGw = bootstrap ? getCurrentGameweek(bootstrap) : null;
  const isGwFinished = bootstrap?.events.find((e) => e.id === currentGw)?.finished === true;
  const { data: liveGw } = useLiveGameweek(currentGw);

  const standings: FplLeagueStanding[] = league?.standings.results ?? [];
  const selectOptions = windowSizeToSelectOptions(windowSize);
  const { rivalEntryIds, userStanding, isWholeLeague } = selectRivalEntryIds(
    standings,
    userEntryId,
    selectOptions
  );

  const allEntryIdSet = new Set<number>(rivalEntryIds);
  allEntryIdSet.add(userEntryId);
  const allEntryIds = Array.from(allEntryIdSet);

  const { data: picksMap, errors: picksErrors } = useRivalPicks(
    allEntryIds,
    currentGw,
    isGwFinished
  );
  const { data: userPicksFromHook } = useEntryPicks(userEntryId, currentGw);

  const userPicks: FplEntryGameweekPicks | undefined =
    picksMap.get(userEntryId) ?? userPicksFromHook;

  return {
    league,
    isLeagueLoading,
    leagueError,
    userStanding,
    boardData: {
      isWholeLeague,
      standings,
      rivalEntryIds,
      picksMap,
      picksErrors,
      userPicks: userPicks ?? null,
      liveGw: liveGw ?? null,
      bootstrap: bootstrap ?? null,
      currentGw,
    },
  };
}

function LeagueStatusCard({ title, meta, body, color }: LeagueStatusCardProps) {
  return (
    <PageShell>
      <PageHeader title={title} meta={meta} />
      <Card paddingHorizontal={16} paddingVertical={14}>
        <Text fontFamily="body" fontSize={13} color={color}>
          {body}
        </Text>
      </Card>
    </PageShell>
  );
}

interface LeagueStatusCardProps {
  title: string;
  meta: string;
  body: string;
  color: 'danger' | 'colorMuted';
}

export function RivalsInner({ leagueId, userEntryId }: RivalsInnerProps) {
  const selection = useLeagueSelection();
  const { league, isLeagueLoading, leagueError, userStanding, boardData } = useRivalsLeagueData(
    leagueId,
    userEntryId,
    selection.windowSize
  );

  if (isLeagueLoading) {
    return (
      <PageShell>
        <PageHeader title={t('rivals.title')} meta={t('rivals.meta_loading_league')} />
      </PageShell>
    );
  }

  if (leagueError || !league) {
    return (
      <LeagueStatusCard
        title={t('rivals.title')}
        meta={`League ${leagueId}`}
        body={t('rivals.load_error')}
        color="danger"
      />
    );
  }

  if (userStanding === null) {
    return (
      <LeagueStatusCard
        title={t('rivals.title')}
        meta={league.league.name}
        body={t('rivals.not_in_league', { entryId: userEntryId })}
        color="colorMuted"
      />
    );
  }

  return (
    <RivalsBoardSection
      leagueName={league.league.name}
      leagueSize={boardData.standings.length}
      userEntryId={userEntryId}
      activeLeagueId={leagueId}
      userStanding={userStanding}
      {...boardData}
      {...selection}
    />
  );
}
