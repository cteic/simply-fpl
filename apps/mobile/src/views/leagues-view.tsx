import { useState } from 'react';

import { useLocalSearchParams, useRouter } from 'expo-router';

import { useThemeName } from 'tamagui';

import { useTranslation } from '@simplyfpl/i18n';
import {
  Button,
  Card,
  FilterButton,
  FNote,
  touchline as ink,
  PageHeader,
  SectionHeader,
  Text,
  TouchlineButton,
  XStack,
  YStack,
} from '@simplyfpl/ui';

import { Screen } from '@/components/screen';
import { TrackedLeagueCard } from '@/components/tracked-league-card';
import { useSavedEntryId } from '@/lib/saved-team';
import { useEntry } from '@/queries/fpl';

const MAX_CLASSIC_LEAGUES = 5;

export function LeaguesView() {
  const { entryId, hydrated } = useSavedEntryId();

  if (!hydrated) {
    return <Screen testID="screen-leagues" />;
  }

  if (entryId === null) {
    return (
      <Screen testID="screen-leagues" topInset>
        <PageHeader
          compact
          tone="stadium"
          title="My Leagues"
          meta="Enter your FPL team ID to see your leagues"
        />
        <Card paddingHorizontal={20} paddingVertical={20}>
          <SectionHeader title="Link your FPL team" />
          <Text fontFamily="body" fontSize={13} color="colorMuted" marginTop={4}>
            Enter your FPL team ID on the Home tab to see your live mini-league standings.
          </Text>
        </Card>
        <FNote>SimplyFPL is not affiliated with the Premier League or Fantasy Premier League</FNote>
      </Screen>
    );
  }

  return <EntryLeagues entryId={entryId} />;
}

interface EntryLeaguesProps {
  entryId: number;
}

function useLeaguePicker(entry: ReturnType<typeof useEntry>['data']) {
  const [activeLeagueId, setActiveLeagueId] = useState<number | null>(null);
  const isTouchline = useThemeName() === 'touchline';
  const router = useRouter();
  const { leagueId } = useLocalSearchParams<{ leagueId?: string }>();

  const classicLeagues = (entry?.leagues?.classic ?? [])
    .filter((l) => l.league_type !== 's')
    .slice(0, MAX_CLASSIC_LEAGUES);

  const requestedId = isTouchline ? Number(leagueId) : activeLeagueId;
  const activeId =
    classicLeagues.find((l) => l.id === requestedId)?.id ?? classicLeagues[0]?.id ?? null;
  const shouldShowTable = isTouchline && classicLeagues.length > 0;
  function selectLeague(id: number) {
    if (isTouchline) router.setParams({ leagueId: String(id) });
    else setActiveLeagueId(id);
  }

  return { classicLeagues, activeId, shouldShowTable, selectLeague };
}

function EntryLeagues({ entryId }: EntryLeaguesProps) {
  const { data: entry, isLoading, isError } = useEntry(entryId);
  const { classicLeagues, activeId, shouldShowTable, selectLeague } = useLeaguePicker(entry);

  return (
    <Screen testID="screen-leagues" topInset>
      {shouldShowTable ? null : (
        <PageHeader
          compact
          tone="stadium"
          title="My Leagues"
          meta={
            entry
              ? `Team ${entryId} · ${entry.name}`
              : `Team ${entryId} · Live mini-league standings`
          }
        />
      )}

      <EntryLeaguesStatus
        isLoading={isLoading}
        isError={isError}
        hasLeagues={classicLeagues.length > 0}
      />

      {classicLeagues.length > 0 ? (
        <LeaguePicker
          leagues={classicLeagues}
          activeId={activeId}
          entryId={entryId}
          onSelect={selectLeague}
        />
      ) : null}

      <FNote>Tap a rival to see your head-to-head. Standings refresh live every 90s.</FNote>
    </Screen>
  );
}

interface StatusCardProps {
  fontSize: number;
  color: string;
  message: string;
}

function StatusCard({ fontSize, color, message }: StatusCardProps) {
  return (
    <Card paddingHorizontal={16} paddingVertical={13}>
      <Text fontFamily="body" fontSize={fontSize} color={color}>
        {message}
      </Text>
    </Card>
  );
}

interface EntryLeaguesStatusProps {
  isLoading: boolean;
  isError: boolean;
  hasLeagues: boolean;
}

function EntryLeaguesStatus({ isLoading, isError, hasLeagues }: EntryLeaguesStatusProps) {
  return (
    <>
      {isLoading ? (
        <StatusCard fontSize={12} color="colorSubtle" message="Loading your leagues…" />
      ) : null}

      {isError ? (
        <StatusCard
          fontSize={13}
          color="danger"
          message="Couldn't load this team. Check the team ID and try again."
        />
      ) : null}

      {!isLoading && !isError && !hasLeagues ? (
        <StatusCard
          fontSize={13}
          color="colorMuted"
          message="No mini-leagues found for this team yet."
        />
      ) : null}
    </>
  );
}

interface LeagueOption {
  id: number;
  name: string;
}

interface LeaguePickerProps {
  leagues: LeagueOption[];
  activeId: number | null;
  entryId: number;
  onSelect: (leagueId: number) => void;
}

function LeaguePicker({ leagues, activeId, entryId, onSelect }: LeaguePickerProps) {
  const router = useRouter();
  const isTouchline = useThemeName() === 'touchline';
  if (isTouchline && activeId !== null) {
    return (
      <TouchlineLeaguePicker
        leagues={leagues}
        entryId={entryId}
        activeId={activeId}
        onSelect={onSelect}
      />
    );
  }
  return (
    <YStack gap={14}>
      <XStack gap={8} flexWrap="wrap">
        {leagues.map((league) => (
          <FilterButton
            key={league.id}
            active={league.id === activeId}
            onPress={() => onSelect(league.id)}
          >
            {league.name}
          </FilterButton>
        ))}
      </XStack>

      {activeId !== null ? (
        <YStack gap={12}>
          <XStack justifyContent="flex-end">
            <Button tone="ghost" size="sm" onPress={() => router.push(`/rivals/${activeId}`)}>
              View rivals →
            </Button>
          </XStack>
          <TrackedLeagueCard key={activeId} leagueId={activeId} myEntryId={entryId} />
        </YStack>
      ) : null}
    </YStack>
  );
}

function TouchlineLeaguePicker({
  leagues,
  activeId,
  entryId,
  onSelect,
}: LeaguePickerProps & { activeId: number }) {
  const router = useRouter();
  const { t } = useTranslation();
  return (
    <YStack marginHorizontal={-12} marginTop={-6} backgroundColor={ink.night}>
      <XStack padding={8} flexWrap="wrap" gap={4}>
        {leagues.map((league) => (
          <TouchlineButton
            key={league.id}
            active={league.id === activeId}
            label={league.name}
            onPress={() => onSelect(league.id)}
          />
        ))}
        <TouchlineButton
          active={false}
          label={t('leagues.cta_view_rivals')}
          onPress={() => router.push(`/rivals/${activeId}`)}
        />
      </XStack>
      <TrackedLeagueCard key={activeId} leagueId={activeId} myEntryId={entryId} />
    </YStack>
  );
}
