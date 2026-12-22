'use client';

import { useState } from 'react';

import { useThemeName } from 'tamagui';

import { ads } from '@simplyfpl/features';
import { describeLeaguePosition, getGameweekPhase } from '@simplyfpl/fpl-client';
import { t, useTranslation } from '@simplyfpl/i18n';
import type { LeaguePosition } from '@simplyfpl/types';
import {
  AdSlot,
  Button,
  Card,
  LeagueCard,
  leagueGaps,
  LeagueTable,
  Text,
  XStack,
  YStack,
} from '@simplyfpl/ui';
import type { LeagueTableRow } from '@simplyfpl/ui';

import { IS_SCOUT_ENABLED } from '@/lib/feature-flags';
import { useBootstrap, useClassicLeague } from '@/queries/fpl';

import { TouchlineLeague } from './touchline-league';

const AD_FREQUENCY = 8;

/** Where the manager stands, in the terms they would use about a rival. */
function summariseLeaguePosition(
  position: LeaguePosition,
  translate: ReturnType<typeof useTranslation>['t'] = t
): string {
  const parts = [
    position.managers === null
      ? translate('league_card.position_only', { rank: position.rank })
      : translate('league_card.position', { rank: position.rank, count: position.managers }),
  ];
  parts.push(...leagueGaps(position, translate));
  if (position.gameweekPlace !== null) {
    parts.push(translate('league_card.gw_place', { place: position.gameweekPlace }));
  }
  return parts.join(' \u00b7 ');
}

interface TrackedLeagueCardProps {
  leagueId: number;
  myEntryId?: number;
}

type ClassicLeague = NonNullable<ReturnType<typeof useClassicLeague>['data']>;

interface LeagueStatusCardProps {
  leagueId: number;
  isLoading: boolean;
  error: unknown;
  data: ClassicLeague | undefined;
}

function LeagueStatusCard({ leagueId, isLoading, error, data }: LeagueStatusCardProps) {
  if (isLoading) {
    return (
      <Card paddingHorizontal={16} paddingVertical={13}>
        <Text fontFamily="body" fontSize={12} color="colorSubtle">
          {t('league_card.loading', { leagueId })}
        </Text>
      </Card>
    );
  }

  if (error || !data) {
    return (
      <Card paddingHorizontal={16} paddingVertical={13}>
        <YStack gap={4}>
          <Text fontFamily="body" fontSize={13} color="danger">
            {t('league_card.error', { leagueId })}
          </Text>
          <Text fontFamily="body" fontSize={11} color="colorSubtle">
            {error instanceof Error ? error.message : 'Unknown error'}
          </Text>
        </YStack>
      </Card>
    );
  }

  return (
    <Card paddingHorizontal={16} paddingVertical={13}>
      <YStack gap={4}>
        <Text fontFamily="body" fontSize={13} fontWeight="600" color="color">
          {data.league.name}
        </Text>
        <Text fontFamily="body" fontSize={12} color="colorSubtle">
          {t('league_card.empty')}
        </Text>
      </YStack>
    </Card>
  );
}

interface StandingsInput {
  data: ClassicLeague;
  myEntryId: number | undefined;
  isExpanded: boolean;
}

function buildStandings({ data, myEntryId, isExpanded }: StandingsInput) {
  const totalRows = data.standings.results.length;
  const position =
    myEntryId === undefined
      ? null
      : describeLeaguePosition(data.standings.results, myEntryId, {
          complete: !data.standings.has_next,
        });
  // Keep the manager's own row on screen. Cutting at ten hid anyone eleventh
  // or lower in their own league until they expanded the table.
  const myIndex =
    myEntryId === undefined
      ? -1
      : data.standings.results.findIndex((row) => row.entry === myEntryId);
  const collapsedCount = Math.max(10, myIndex + 1);
  const visible =
    isExpanded || totalRows <= collapsedCount
      ? data.standings.results
      : data.standings.results.slice(0, collapsedCount);

  const rows: LeagueTableRow[] = visible.map((row) => ({
    position: row.rank,
    managerName: row.player_name,
    teamName: row.entry_name,
    entryId: row.entry,
    isYou: myEntryId !== undefined && row.entry === myEntryId,
    gwScore: row.event_total,
    totalPoints: row.total,
  }));

  const chunks: LeagueTableRow[][] = [];
  for (let i = 0; i < rows.length; i += AD_FREQUENCY) {
    chunks.push(rows.slice(i, i + AD_FREQUENCY));
  }

  return { totalRows, position, collapsedCount, chunks, visible };
}

interface LeagueChunksProps {
  leagueName: string;
  chunks: LeagueTableRow[][];
  totalRows: number;
  isLive: boolean;
  position: LeaguePosition | null;
  onRowClick: ((theirEntryId: number) => void) | undefined;
  isAdFree: boolean;
}

function LeagueChunks({
  leagueName,
  chunks,
  totalRows,
  isLive,
  position,
  onRowClick,
  isAdFree,
}: LeagueChunksProps) {
  return (
    <>
      {chunks.map((chunk, idx) =>
        idx === 0 ? (
          <LeagueCard
            key={idx}
            name={leagueName}
            meta={`Classic · ${totalRows} managers`}
            rows={chunk}
            badge={isLive ? t('league_card.badge_live') : undefined}
            summary={position ? summariseLeaguePosition(position) : undefined}
            {...(onRowClick !== undefined ? { onRowClick } : {})}
          />
        ) : (
          <YStack key={idx} gap={6}>
            <AdSlot placement="leagues-row" minHeight={120} adFree={isAdFree} />
            <Card>
              <LeagueTable rows={chunk} {...(onRowClick !== undefined ? { onRowClick } : {})} />
            </Card>
          </YStack>
        )
      )}
    </>
  );
}

interface LeagueActionsProps {
  leagueId: number;
  totalRows: number;
  collapsedCount: number;
  isExpanded: boolean;
  onToggle: () => void;
}

function LeagueActions({
  leagueId,
  totalRows,
  collapsedCount,
  isExpanded,
  onToggle,
}: LeagueActionsProps) {
  return (
    <XStack gap={8}>
      <Button
        tone="primary"
        size="sm"
        onPress={() => {
          window.location.href = `/rivals/${leagueId}`;
        }}
      >
        {t('league_card.cta_rivals')}
      </Button>
      {IS_SCOUT_ENABLED ? (
        <Button
          tone="ghost"
          size="sm"
          onPress={() => {
            window.location.href = `/press/${leagueId}`;
          }}
        >
          {t('league_card.cta_press')}
        </Button>
      ) : null}
      {totalRows > collapsedCount ? (
        <Button tone="ghost" size="sm" onPress={onToggle}>
          {isExpanded
            ? t('league_card.show_top_10')
            : t('league_card.show_all', { count: totalRows })}
        </Button>
      ) : null}
    </XStack>
  );
}

function matchupLink(myEntryId: number | undefined) {
  if (myEntryId === undefined) return undefined;
  return (theirEntryId: number) => window.location.assign(`/h2h/${myEntryId}/${theirEntryId}`);
}

export function TrackedLeagueCard({ leagueId, myEntryId }: TrackedLeagueCardProps) {
  const isTouchline = useThemeName() === 'touchline';
  const { t: translate } = useTranslation();
  const isAdFree = ads.useAdFree();
  const { data, isLoading, error } = useClassicLeague(leagueId);
  const { data: bootstrap } = useBootstrap();
  const [isExpanded, setIsExpanded] = useState(false);

  if (isLoading || error || !data || data.standings.results.length === 0) {
    return <LeagueStatusCard leagueId={leagueId} isLoading={isLoading} error={error} data={data} />;
  }

  const { totalRows, position, collapsedCount, chunks, visible } = buildStandings({
    data,
    myEntryId,
    isExpanded,
  });
  const isLive = bootstrap ? getGameweekPhase(bootstrap) === 'live' : false;

  const onRowClick = matchupLink(myEntryId);
  const shared = { position, isLive, isAdFree };

  return (
    <YStack gap={6}>
      {isTouchline ? (
        <TouchlineLeague
          name={data.league.name}
          standings={visible}
          {...shared}
          summary={position ? summariseLeaguePosition(position, translate) : undefined}
          chunkSize={AD_FREQUENCY}
          myEntryId={myEntryId}
          onSelect={onRowClick}
        />
      ) : (
        <LeagueChunks
          leagueName={data.league.name}
          chunks={chunks}
          totalRows={totalRows}
          {...shared}
          onRowClick={onRowClick}
        />
      )}
      <LeagueActions
        leagueId={leagueId}
        totalRows={totalRows}
        collapsedCount={collapsedCount}
        isExpanded={isExpanded}
        onToggle={() => setIsExpanded((v: boolean) => !v)}
      />
    </YStack>
  );
}
