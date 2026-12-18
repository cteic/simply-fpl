import { useLocalSearchParams, useRouter } from 'expo-router';

import { rivals } from '@simplyfpl/features';
import { getCurrentGameweek } from '@simplyfpl/fpl-client';
import type { FplEntryGameweekPicks, FplLeagueStanding } from '@simplyfpl/types';

import { Screen } from '@/components/screen';
import { classifyLeagueError } from '@/lib/league-error';
import { parseLeagueId } from '@/lib/league-id';
import { useSavedEntryId } from '@/lib/saved-team';
import { useBootstrap, useClassicLeague, useEntryPicks, useLiveGameweek } from '@/queries/fpl';
import { Header, RivalsBoardSection } from '@/views/rivals-board';
import { RivalsMessage } from '@/views/rivals-message';
import type { MessageAction } from '@/views/rivals-message';

const { selectRivalEntryIds, useRivalPicks } = rivals;

function useLeaguesExit(): MessageAction {
  const router = useRouter();
  return { label: 'Back to leagues', tone: 'ghost', onPress: () => router.navigate('/leagues') };
}

export function RivalsView() {
  const params = useLocalSearchParams<{ leagueId?: string }>();
  const leagueId = parseLeagueId(params.leagueId);
  const { entryId, hydrated } = useSavedEntryId();

  const leaguesExit = useLeaguesExit();

  if (leagueId === null) {
    return (
      <RivalsMessage
        meta="Invalid league ID"
        color="colorMuted"
        message="That link doesn't point to a league. Open one of your mini-leagues to see your rivals."
        actions={[leaguesExit]}
      />
    );
  }

  if (!hydrated) {
    return (
      <Screen testID="screen-rivals">
        <Header title="Rivals" meta="Loading…" />
      </Screen>
    );
  }

  if (entryId === null) {
    return <NoTeamView />;
  }

  return <RivalsInner leagueId={leagueId} userEntryId={entryId} />;
}

function NoTeamView() {
  const router = useRouter();
  return (
    <RivalsMessage
      meta="Tell us your team ID to see your rivals"
      color="colorMuted"
      message="We pull the closest managers from your mini-league once we know your team ID."
      actions={[{ label: 'Enter team ID', tone: 'primary', onPress: () => router.navigate('/') }]}
    />
  );
}

interface RivalsInnerProps {
  leagueId: number;
  userEntryId: number;
}

// Bootstrap has no refetch interval, so a failed load would otherwise leave
// the board on "Loading live data…" for good. Report the failure and let the
// user retry both requests.
function useLiveData() {
  const bootstrapQuery = useBootstrap();
  const bootstrap = bootstrapQuery.data ?? null;
  const currentGw = bootstrap ? getCurrentGameweek(bootstrap) : null;
  const isGwFinished = bootstrap?.events.find((e) => e.id === currentGw)?.finished === true;
  const liveQuery = useLiveGameweek(currentGw);
  return {
    bootstrap,
    currentGw,
    isGwFinished,
    liveGw: liveQuery.data ?? null,
    isLiveDataFailed: bootstrapQuery.isError || liveQuery.isError,
    retryLiveData: () => {
      if (bootstrapQuery.isError) void bootstrapQuery.refetch();
      if (liveQuery.isError) void liveQuery.refetch();
    },
  };
}

function useRivalsData(leagueId: number, userEntryId: number) {
  const { data: league, isLoading, error, refetch } = useClassicLeague(leagueId);
  const live = useLiveData();
  const { currentGw, isGwFinished } = live;

  const standings: FplLeagueStanding[] = league?.standings.results ?? [];
  const { rivalEntryIds, userStanding, isWholeLeague } = selectRivalEntryIds(
    standings,
    userEntryId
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
    isLeagueLoading: isLoading,
    leagueError: error,
    retryLeague: () => {
      void refetch();
      live.retryLiveData();
    },
    ...live,
    standings,
    rivalEntryIds,
    userStanding,
    isWholeLeague,
    picksMap,
    picksErrors,
    userPicks: userPicks ?? null,
  };
}

interface LeagueErrorViewProps {
  leagueId: number;
  error: unknown;
  onRetry: () => void;
}

function LeagueErrorView({ leagueId, error, onRetry }: LeagueErrorViewProps) {
  const leaguesExit = useLeaguesExit();
  if (classifyLeagueError(error) === 'not-found') {
    return (
      <RivalsMessage
        meta={`League ${leagueId}`}
        color="danger"
        message="We couldn't find this league. It may have been deleted, or the link is wrong."
        actions={[leaguesExit]}
      />
    );
  }
  return (
    <RivalsMessage
      meta={`League ${leagueId}`}
      color="danger"
      message="Couldn't load this league right now. Check your connection and try again."
      actions={[{ label: 'Try again', tone: 'primary', onPress: onRetry }, leaguesExit]}
    />
  );
}

function RivalsInner({ leagueId, userEntryId }: RivalsInnerProps) {
  const data = useRivalsData(leagueId, userEntryId);
  const leaguesExit = useLeaguesExit();
  const { league, userStanding } = data;

  if (data.isLeagueLoading) {
    return (
      <Screen testID="screen-rivals">
        <Header title="Rivals" meta="Loading league…" />
      </Screen>
    );
  }

  if (data.leagueError || !league) {
    return (
      <LeagueErrorView leagueId={leagueId} error={data.leagueError} onRetry={data.retryLeague} />
    );
  }

  if (userStanding === null) {
    return (
      <RivalsMessage
        meta={league.league.name}
        color="colorMuted"
        message={`Team ${userEntryId} isn't in this league. Pick a league you've joined.`}
        actions={[leaguesExit]}
      />
    );
  }

  return (
    <RivalsBoardSection
      leagueName={league.league.name}
      leagueSize={data.standings.length}
      isWholeLeague={data.isWholeLeague}
      userEntryId={userEntryId}
      userStanding={userStanding}
      standings={data.standings}
      rivalEntryIds={data.rivalEntryIds}
      picksMap={data.picksMap}
      picksErrors={data.picksErrors}
      userPicks={data.userPicks}
      liveGw={data.liveGw}
      bootstrap={data.bootstrap}
      currentGw={data.currentGw}
      isLiveDataFailed={data.isLiveDataFailed}
      onRetryLiveData={data.retryLiveData}
    />
  );
}
