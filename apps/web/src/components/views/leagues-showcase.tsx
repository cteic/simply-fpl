'use client';

import { useEffect, useState } from 'react';

import { useRouter } from 'next/navigation';

import { useThemeName } from 'tamagui';

import { auth } from '@simplyfpl/features';
import { t } from '@simplyfpl/i18n';
import type { FplEntry } from '@simplyfpl/types';
import {
  Button,
  Card,
  FilterButton,
  FNote,
  PageHeader,
  PageShell,
  SectionHeader,
  SkeletonLeagueTable,
  Text,
  TouchlineButton,
  XStack,
  YStack,
} from '@simplyfpl/ui';

import { IS_AUTH_ENABLED } from '@/lib/feature-flags';
import { useSavedEntryId } from '@/lib/saved-entry-id';
import { useEntry } from '@/queries/fpl';

import { TrackedLeagueCard } from './tracked-league-card';

const { useAuth } = auth;

const MAX_CLASSIC_LEAGUES = 5;

export function LeaguesShowcase() {
  const { session, isLoading: isAuthLoading } = useAuth();
  const entryId = useSavedEntryId();
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    setIsHydrated(true);
  }, []);

  if (isAuthLoading || !isHydrated) {
    return (
      <PageShell>
        <PageHeader title={t('leagues.title')} meta={t('common.loading')} />
        <SkeletonLeagueTable />
      </PageShell>
    );
  }

  if (entryId === null) {
    return <NoTeamView signedIn={session !== null} />;
  }

  return <EntryLeaguesView key={entryId} entryId={entryId} signedIn={session !== null} />;
}

function visibleLeagues(entry: FplEntry | undefined) {
  return (entry?.leagues?.classic ?? [])
    .filter((league) => league.league_type !== 's')
    .slice(0, MAX_CLASSIC_LEAGUES);
}

function EntryLeaguesView({ entryId, signedIn }: { entryId: number; signedIn: boolean }) {
  const isTouchline = useThemeName() === 'touchline';
  const { data: entry, isLoading, isError } = useEntry(entryId);
  const [activeLeagueId, setActiveLeagueId] = useState<number | null>(null);

  const classicLeagues = visibleLeagues(entry);
  const activeId = activeLeagueId ?? classicLeagues[0]?.id ?? null;

  return (
    <PageShell>
      {isTouchline && activeId !== null ? null : (
        <PageHeader
          tone="stadium"
          title={t('leagues.title')}
          meta={
            entry ? `Team ${entryId} · ${entry.name}` : t('leagues.meta_loading_team', { entryId })
          }
        />
      )}

      <LeagueTabsBody
        isLoading={isLoading}
        isError={isError}
        leagues={classicLeagues}
        activeId={activeId}
        onSelect={setActiveLeagueId}
        myEntryId={entryId}
      />

      {IS_AUTH_ENABLED && !signedIn ? (
        <Card paddingHorizontal={20} paddingVertical={16} marginTop={20}>
          <Text fontFamily="body" fontSize={12} color="colorSubtle">
            {t('leagues.sign_in_note')}
          </Text>
          <XStack marginTop={8}>
            <Button
              tone="ghost"
              size="sm"
              onPress={() => {
                window.location.href = '/login';
              }}
            >
              {t('nav.sign_in')}
            </Button>
          </XStack>
        </Card>
      ) : null}

      <FNote>{t('common.disclaimer')}</FNote>
    </PageShell>
  );
}

function NoTeamView({ signedIn }: { signedIn: boolean }) {
  return (
    <PageShell>
      <PageHeader title={t('leagues.title')} meta={t('leagues.meta_no_team')} />

      <Card paddingHorizontal={24} paddingVertical={24} marginBottom={20}>
        <SectionHeader title={t('leagues.section_link_team')} />
        <YStack gap={10} marginTop={4}>
          <Text fontFamily="body" fontSize={13} color="colorMuted">
            {t('leagues.link_body')}
          </Text>
          <XStack gap={10}>
            <Button
              tone="primary"
              size="md"
              onPress={() => {
                window.location.href = '/';
              }}
            >
              {t('common.cta_enter_team_id')}
            </Button>
            {IS_AUTH_ENABLED && !signedIn ? (
              <Button
                tone="ghost"
                size="md"
                onPress={() => {
                  window.location.href = '/login';
                }}
              >
                {t('nav.sign_in')}
              </Button>
            ) : null}
          </XStack>
        </YStack>
      </Card>

      <FNote>{t('common.disclaimer')}</FNote>
    </PageShell>
  );
}

interface LeagueTab {
  id: number;
  name: string;
}

interface LeagueTabPickerProps {
  leagues: LeagueTab[];
  activeId: number | null;
  onSelect: (leagueId: number) => void;
}

function LeagueTabPicker({ leagues, activeId, onSelect }: LeagueTabPickerProps) {
  const isTouchline = useThemeName() === 'touchline';
  if (isTouchline) {
    if (leagues.length < 2) return null;
    return (
      <XStack gap={4} flexWrap="wrap" role="group" aria-label={t('leagues.aria_mini_leagues')}>
        {leagues.map((league) => (
          <TouchlineButton
            key={league.id}
            label={league.name}
            active={league.id === activeId}
            onPress={() => onSelect(league.id)}
          />
        ))}
      </XStack>
    );
  }
  return (
    <XStack
      gap={6}
      flexWrap="wrap"
      alignItems="center"
      backgroundColor="surface"
      borderWidth={1}
      borderColor="border"
      borderRadius="7"
      paddingHorizontal={6}
      paddingVertical={6}
      role="group"
      aria-label={t('leagues.aria_mini_leagues')}
    >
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
  );
}

interface LeagueTabsBodyProps {
  isLoading: boolean;
  isError: boolean;
  leagues: LeagueTab[];
  activeId: number | null;
  onSelect: (leagueId: number) => void;
  myEntryId: number;
}

function LeagueTabsBody(props: LeagueTabsBodyProps) {
  const { isLoading, isError, leagues, activeId, onSelect, myEntryId } = props;

  const router = useRouter();
  const isTouchline = useThemeName() === 'touchline';

  if (isLoading) {
    return <SkeletonLeagueTable />;
  }

  if (isError) {
    return (
      <Card paddingHorizontal={16} paddingVertical={13}>
        <Text fontFamily="body" fontSize={13} color="danger">
          {t('leagues.error_load_team')}
        </Text>
      </Card>
    );
  }

  if (leagues.length === 0) {
    return (
      <Card paddingHorizontal={16} paddingVertical={13}>
        <Text fontFamily="body" fontSize={13} color="colorMuted">
          {t('leagues.empty_leagues')}
        </Text>
      </Card>
    );
  }

  const activeCard =
    activeId !== null ? (
      <TrackedLeagueCard key={activeId} leagueId={activeId} myEntryId={myEntryId} />
    ) : null;
  return (
    <YStack gap={14} marginTop={isTouchline && leagues.length === 1 ? 'sm:-20px' : 0}>
      <LeagueTabPicker leagues={leagues} activeId={activeId} onSelect={onSelect} />
      {activeId !== null ? (
        <YStack gap={12}>
          {isTouchline ? activeCard : null}
          <XStack justifyContent="flex-end">
            <Button tone="primary" size="sm" onPress={() => router.push(`/rivals/${activeId}`)}>
              {t('leagues.cta_view_rivals')}
            </Button>
          </XStack>
          {isTouchline ? null : activeCard}
        </YStack>
      ) : null}
    </YStack>
  );
}
