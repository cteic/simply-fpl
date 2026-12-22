import { useState } from 'react';
import type { ReactNode } from 'react';

import { useRouter } from 'expo-router';

import { useThemeName } from 'tamagui';

import { describeLeaguePosition, getGameweekPhase } from '@simplyfpl/fpl-client';
import { formatOrdinal, t as translateDefault, useTranslation } from '@simplyfpl/i18n';
import type { FplBootstrapStatic, FplLeague, LeaguePosition } from '@simplyfpl/types';
import {
  Button,
  Card,
  touchline as ink,
  LeagueCard,
  leagueGaps,
  Text,
  TouchlineButton,
  TouchlineFrank,
  TouchlineTable,
  TouchlineTitle,
  XStack,
  YStack,
} from '@simplyfpl/ui';
import type { LeagueTableRow } from '@simplyfpl/ui';

import { useBootstrap, useClassicLeague } from '@/queries/fpl';
import { expansionLabel, tableRows } from '@/views/touchline-data';

function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  const unit = n % 10;
  if (unit === 1) return `${n}st`;
  if (unit === 2) return `${n}nd`;
  if (unit === 3) return `${n}rd`;
  return `${n}th`;
}

/** Where the manager stands, in the terms they would use about a rival. */
function summariseLeaguePosition(
  position: LeaguePosition,
  translate: ReturnType<typeof useTranslation>['t'] = translateDefault
): string {
  const rank = ordinal(position.rank);
  const parts = [position.managers === null ? rank : rank + ' of ' + String(position.managers)];
  parts.push(...leagueGaps(position, translate));
  if (position.gameweekPlace !== null) {
    parts.push(ordinal(position.gameweekPlace) + ' best this GW');
  }
  return parts.join(' \u00b7 ');
}

interface TrackedLeagueCardProps {
  leagueId: number;
  myEntryId: number;
}

interface LeagueMessageCardProps {
  children: ReactNode;
  fontSize: number;
  color: string;
}

function LeagueMessageCard({ children, fontSize, color }: LeagueMessageCardProps) {
  return (
    <Card paddingHorizontal={16} paddingVertical={13}>
      <Text fontFamily="body" fontSize={fontSize} color={color}>
        {children}
      </Text>
    </Card>
  );
}

function toLeagueTableRows(results: FplLeague['standings']['results'], myEntryId: number) {
  return results.map(
    (row): LeagueTableRow => ({
      position: row.rank,
      managerName: row.player_name,
      teamName: row.entry_name,
      entryId: row.entry,
      isYou: row.entry === myEntryId,
      gwScore: row.event_total,
      totalPoints: row.total,
    })
  );
}

interface TrackedLeagueTableProps {
  data: FplLeague;
  bootstrap: FplBootstrapStatic | undefined;
  myEntryId: number;
  isExpanded: boolean;
  onToggleExpanded: () => void;
}

function TrackedLeagueTable(props: TrackedLeagueTableProps) {
  const { data, bootstrap, myEntryId, isExpanded, onToggleExpanded } = props;
  const router = useRouter();
  const isTouchline = useThemeName() === 'touchline';
  const { t } = useTranslation();
  const totalRows = data.standings.results.length;
  const position = describeLeaguePosition(data.standings.results, myEntryId, {
    complete: !data.standings.has_next,
  });
  // Keep the manager's own row on screen. Cutting at ten hid anyone eleventh
  // or lower in their own league until they tapped to expand.
  const myIndex = data.standings.results.findIndex((row) => row.entry === myEntryId);
  const collapsedCount = Math.max(10, myIndex + 1);
  const visible =
    isExpanded || totalRows <= collapsedCount
      ? data.standings.results
      : data.standings.results.slice(0, collapsedCount);
  const phase = bootstrap ? getGameweekPhase(bootstrap) : null;

  function onRowClick(theirEntryId: number) {
    router.push({ pathname: '/h2h', params: { you: myEntryId, them: theirEntryId } });
  }

  if (isTouchline)
    return (
      <TouchlineLeague {...props} {...{ visible, position, myIndex, collapsedCount, onRowClick }} />
    );

  return (
    <YStack gap={6}>
      <LeagueCard
        name={data.league.name}
        meta={`Classic · ${totalRows} managers`}
        rows={toLeagueTableRows(visible, myEntryId)}
        badge={phase === 'live' ? 'Live' : undefined}
        summary={position ? summariseLeaguePosition(position) : undefined}
        onRowClick={onRowClick}
      />
      {totalRows > collapsedCount ? (
        <XStack>
          <Button tone="ghost" size="sm" onPress={onToggleExpanded}>
            {expansionLabel(isExpanded, totalRows, t)}
          </Button>
        </XStack>
      ) : null}
    </YStack>
  );
}

export function TrackedLeagueCard({ leagueId, myEntryId }: TrackedLeagueCardProps) {
  const { data, isLoading, error } = useClassicLeague(leagueId);
  const { data: bootstrap } = useBootstrap();
  const { t } = useTranslation();
  const [isExpanded, setExpanded] = useState(false);

  if (isLoading) {
    return (
      <LeagueMessageCard fontSize={12} color="colorSubtle">
        Loading league {leagueId}…
      </LeagueMessageCard>
    );
  }

  if (error || !data) {
    return (
      <LeagueMessageCard fontSize={13} color="danger">
        Couldn't load league {leagueId}
      </LeagueMessageCard>
    );
  }

  if (data.standings.results.length === 0) {
    return (
      <LeagueMessageCard fontSize={13} color="colorMuted">
        {t('league_card.empty')}
      </LeagueMessageCard>
    );
  }

  return (
    <TrackedLeagueTable
      data={data}
      bootstrap={bootstrap}
      myEntryId={myEntryId}
      isExpanded={isExpanded}
      onToggleExpanded={() => setExpanded((v) => !v)}
    />
  );
}

function TableControls({ onCompare }: { onCompare: () => void }) {
  const { t } = useTranslation();
  return (
    <XStack padding={8} gap={6} alignItems="center">
      <Text
        fontFamily="body"
        fontWeight="700"
        fontSize={14}
        color={ink.gold}
        backgroundColor={ink.slate}
        flex={1}
        textAlign="center"
        paddingVertical={10}
      >
        {t('touchline.table')}
      </Text>
      <TouchlineButton active={false} label={t('h2h.title')} onPress={onCompare} />
    </XStack>
  );
}

interface TouchlineLeagueProps extends TrackedLeagueTableProps {
  visible: FplLeague['standings']['results'];
  position: LeaguePosition | null;
  myIndex: number;
  collapsedCount: number;
  onRowClick: (id: number) => void;
}

function TouchlineLeague(props: TouchlineLeagueProps) {
  const {
    data,
    myEntryId,
    isExpanded,
    onToggleExpanded,
    visible,
    position,
    myIndex,
    collapsedCount,
    onRowClick,
  } = props;
  const router = useRouter();
  const { t, locale } = useTranslation();
  const results = data.standings.results;
  const totalRows = results.length;
  const neighbour = results[myIndex - 1] ?? results[myIndex + 1];
  const meta = position ? formatOrdinal(position.rank, locale) : t('touchline.league');
  return (
    <YStack testID="touchline-league">
      <TouchlineTitle title={data.league.name} meta={meta} />
      <TableControls
        onCompare={() => {
          if (position && neighbour) onRowClick(neighbour.entry);
          else router.navigate('/h2h');
        }}
      />
      <TouchlineTable rows={tableRows(visible, myEntryId)} onSelect={onRowClick} />
      {totalRows > collapsedCount ? (
        <XStack padding={8}>
          <TouchlineButton
            active={false}
            onPress={onToggleExpanded}
            label={expansionLabel(isExpanded, totalRows, t)}
          />
        </XStack>
      ) : null}
      {position ? (
        <TouchlineFrank
          note={summariseLeaguePosition(position, t)}
          celebrate={position.movement > 0}
          onPress={() => router.navigate('/frank')}
        />
      ) : null}
    </YStack>
  );
}
