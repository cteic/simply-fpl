import { useState } from 'react';
import type { ReactNode } from 'react';

import { useRouter } from 'expo-router';

import { describeLeaguePosition, getGameweekPhase } from '@simplyfpl/fpl-client';
import type { FplBootstrapStatic, FplLeague, LeaguePosition } from '@simplyfpl/types';
import { Button, Card, LeagueCard, Text, XStack, YStack } from '@simplyfpl/ui';
import type { LeagueTableRow } from '@simplyfpl/ui';

import { useBootstrap, useClassicLeague } from '@/queries/fpl';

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
function summariseLeaguePosition(position: LeaguePosition): string {
  const parts = [
    position.managers === null
      ? ordinal(position.rank)
      : `${ordinal(position.rank)} of ${position.managers}`,
  ];
  if (position.above) {
    parts.push(
      position.above.gap === 0
        ? `level with ${position.above.name}`
        : `${position.above.gap} behind ${position.above.name}`
    );
  }
  if (position.below) parts.push(`${position.below.gap} clear of ${position.below.name}`);
  if (position.gameweekPlace !== null) {
    parts.push(`${ordinal(position.gameweekPlace)} best this GW`);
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
      <Text fontFamily="$body" fontSize={fontSize} color={color}>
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

function TrackedLeagueTable({
  data,
  bootstrap,
  myEntryId,
  isExpanded,
  onToggleExpanded,
}: TrackedLeagueTableProps) {
  const router = useRouter();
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

  const rows = toLeagueTableRows(visible, myEntryId);

  function onRowClick(theirEntryId: number) {
    router.push({ pathname: '/h2h', params: { you: myEntryId, them: theirEntryId } });
  }

  return (
    <YStack gap={6}>
      <LeagueCard
        name={data.league.name}
        meta={`Classic · ${totalRows} managers`}
        rows={rows}
        badge={phase === 'live' ? 'Live' : undefined}
        summary={position ? summariseLeaguePosition(position) : undefined}
        onRowClick={onRowClick}
      />
      {totalRows > collapsedCount ? (
        <XStack>
          <Button tone="ghost" size="sm" onPress={onToggleExpanded}>
            {isExpanded ? 'Show fewer' : `Show all ${totalRows}`}
          </Button>
        </XStack>
      ) : null}
    </YStack>
  );
}

export function TrackedLeagueCard({ leagueId, myEntryId }: TrackedLeagueCardProps) {
  const { data, isLoading, error } = useClassicLeague(leagueId);
  const { data: bootstrap } = useBootstrap();
  const [isExpanded, setExpanded] = useState(false);

  if (isLoading) {
    return (
      <LeagueMessageCard fontSize={12} color="$colorSubtle">
        Loading league {leagueId}…
      </LeagueMessageCard>
    );
  }

  if (error || !data) {
    return (
      <LeagueMessageCard fontSize={13} color="$danger">
        Couldn't load league {leagueId}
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
