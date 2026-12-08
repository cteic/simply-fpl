import { useLocalSearchParams, useRouter } from 'expo-router';

import { rivals } from '@simplyfpl/features';
import { getCurrentGameweek } from '@simplyfpl/fpl-client';
import type { FplEntryGameweekPicks, FplLeagueStanding } from '@simplyfpl/types';
import { Button, Card, Text, XStack, YStack } from '@simplyfpl/ui';

import { Screen } from '@/components/screen';
import { useSavedEntryId } from '@/lib/saved-team';
import { useBootstrap, useClassicLeague, useEntryPicks, useLiveGameweek } from '@/queries/fpl';
import { Header, RivalsBoardSection } from '@/views/rivals-board';

const { selectRivalEntryIds, useRivalPicks } = rivals;

function parseLeagueId(raw: string | string[] | undefined): number | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== 'string') return null;
  const parsed = parseInt(value, 10);
  if (Number.isNaN(parsed) || parsed <= 0) return null;
  return parsed;
}

export function RivalsView() {
  const params = useLocalSearchParams<{ leagueId?: string }>();
  const leagueId = parseLeagueId(params.leagueId);
  const { entryId, hydrated } = useSavedEntryId();

  if (leagueId === null) {
    return (
      <Screen testID="screen-rivals">
        <Header title="Rivals" meta="Invalid league ID" />
        <Card paddingHorizontal={16} paddingVertical={14}>
          <Text fontFamily="$body" fontSize={13} color="$colorMuted">
            Open one of your mini-leagues to see your rivals.
          </Text>
        </Card>
      </Screen>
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
    <Screen testID="screen-rivals">
      <Header title="Rivals" meta="Tell us your team ID to see your rivals" />
      <Card paddingHorizontal={20} paddingVertical={20}>
        <YStack gap={10}>
          <Text fontFamily="$body" fontSize={13} color="$colorMuted">
            We pull the closest managers from your mini-league once we know your team ID.
          </Text>
          <XStack>
            <Button tone="primary" size="md" onPress={() => router.push('/')}>
              Enter team ID
            </Button>
          </XStack>
        </YStack>
      </Card>
    </Screen>
  );
}

interface RivalsInnerProps {
  leagueId: number;
  userEntryId: number;
}

function useRivalsData(leagueId: number, userEntryId: number) {
  const { data: league, isLoading, error } = useClassicLeague(leagueId);
  const { data: bootstrap } = useBootstrap();
  const currentGw = bootstrap ? getCurrentGameweek(bootstrap) : null;
  const { data: liveGw } = useLiveGameweek(currentGw);

  const standings: FplLeagueStanding[] = league?.standings.results ?? [];
  const { rivalEntryIds, userStanding, isWholeLeague } = selectRivalEntryIds(
    standings,
    userEntryId
  );

  const allEntryIdSet = new Set<number>(rivalEntryIds);
  allEntryIdSet.add(userEntryId);
  const allEntryIds = Array.from(allEntryIdSet);

  const { data: picksMap, errors: picksErrors } = useRivalPicks(allEntryIds, currentGw);
  const { data: userPicksFromHook } = useEntryPicks(userEntryId, currentGw);

  const userPicks: FplEntryGameweekPicks | undefined =
    picksMap.get(userEntryId) ?? userPicksFromHook;

  return {
    league,
    isLeagueLoading: isLoading,
    leagueError: error,
    bootstrap: bootstrap ?? null,
    currentGw,
    liveGw: liveGw ?? null,
    standings,
    rivalEntryIds,
    userStanding,
    isWholeLeague,
    picksMap,
    picksErrors,
    userPicks: userPicks ?? null,
  };
}

interface RivalsMessageProps {
  meta: string;
  color: string;
  message: string;
}

function RivalsMessage({ meta, color, message }: RivalsMessageProps) {
  return (
    <Screen testID="screen-rivals">
      <Header title="Rivals" meta={meta} />
      <Card paddingHorizontal={16} paddingVertical={14}>
        <Text fontFamily="$body" fontSize={13} color={color}>
          {message}
        </Text>
      </Card>
    </Screen>
  );
}

function RivalsInner({ leagueId, userEntryId }: RivalsInnerProps) {
  const data = useRivalsData(leagueId, userEntryId);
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
      <RivalsMessage
        meta={`League ${leagueId}`}
        color="$danger"
        message="Couldn't load this league. Double-check the league ID."
      />
    );
  }

  if (userStanding === null) {
    return (
      <RivalsMessage
        meta={league.league.name}
        color="$colorMuted"
        message={`Team ${userEntryId} isn't in this league. Pick a league you've joined.`}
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
    />
  );
}
