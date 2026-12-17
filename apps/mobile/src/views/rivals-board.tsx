import { useMemo } from 'react';

import { useRouter } from 'expo-router';

import { rivals } from '@simplyfpl/features';
import type { RivalRow } from '@simplyfpl/features/rivals';
import { useLocale } from '@simplyfpl/i18n';
import type {
  FplBootstrapStatic,
  FplEntryGameweekPicks,
  FplLeagueStanding,
  FplLiveGameweek,
} from '@simplyfpl/types';
import { Card, FNote, RivalCell, Text, YStack } from '@simplyfpl/ui';

import { Screen } from '@/components/screen';
import { selectDifferentialsPanelState } from '@/views/differentials-panel-state';
import type { DifferentialsPanelState } from '@/views/differentials-panel-state';
import { LiveDataNotice } from '@/views/live-data-notice';
import { DifferentialsSection } from '@/views/rivals-differentials';
import type { BoardLookups } from '@/views/rivals-differentials';

const { computeRivalsBoard } = rivals;

interface HeaderProps {
  title: string;
  meta: string;
}

export function Header({ title, meta }: HeaderProps) {
  return (
    <YStack>
      <Text fontFamily="$body" fontSize={21} fontWeight="600" letterSpacing={-0.4} color="$color">
        {title}
      </Text>
      <Text fontFamily="$body" fontSize={12} color="$colorMuted" marginTop={4}>
        {meta}
      </Text>
    </YStack>
  );
}

export interface RivalsBoardProps {
  leagueName: string;
  leagueSize: number;
  isWholeLeague: boolean;
  userEntryId: number;
  userStanding: FplLeagueStanding;
  standings: FplLeagueStanding[];
  rivalEntryIds: number[];
  picksMap: Map<number, FplEntryGameweekPicks>;
  picksErrors: Map<number, Error>;
  userPicks: FplEntryGameweekPicks | null;
  liveGw: FplLiveGameweek | null;
  bootstrap: FplBootstrapStatic | null;
  currentGw: number | null;
  isLiveDataFailed: boolean;
  onRetryLiveData: () => void;
}

function useBoardLookups(
  bootstrap: FplBootstrapStatic | null,
  liveGw: FplLiveGameweek | null
): BoardLookups {
  const playerLookup = useMemo(() => {
    if (bootstrap === null) return null;
    return new Map(bootstrap.elements.map((p) => [p.id, p]));
  }, [bootstrap]);

  const teamLookup = useMemo(() => {
    if (bootstrap === null) return null;
    return new Map(bootstrap.teams.map((t) => [t.id, t]));
  }, [bootstrap]);

  const liveLookup = useMemo(() => {
    if (liveGw === null) return null;
    return new Map(liveGw.elements.map((e) => [e.id, e]));
  }, [liveGw]);

  return { playerLookup, teamLookup, liveLookup };
}

interface OrderedRow {
  entryId: number;
  standing: FplLeagueStanding;
  row: RivalRow | undefined;
}

function useOrderedRows(
  props: RivalsBoardProps,
  standingsByEntry: Map<number, FplLeagueStanding>,
  isReady: boolean
): OrderedRow[] {
  const { userEntryId, rivalEntryIds, picksMap, standings, liveGw, bootstrap } = props;

  const includedEntryIds = useMemo(
    () => [userEntryId, ...rivalEntryIds],
    [userEntryId, rivalEntryIds]
  );

  const rivalsData = useMemo(() => {
    return includedEntryIds.flatMap((entryId) => {
      const picks = picksMap.get(entryId);
      const standing = standingsByEntry.get(entryId);
      if (!picks || !standing) return [];
      return [
        {
          entryId,
          entryName: standing.entry_name,
          playerName: standing.player_name,
          picks,
        },
      ];
    });
  }, [includedEntryIds, picksMap, standingsByEntry]);

  const board = useMemo(() => {
    if (!isReady || liveGw === null || bootstrap === null) return [];
    return computeRivalsBoard({
      userEntryId,
      leagueStandings: standings,
      rivalsData,
      liveGw,
      bootstrap,
    });
  }, [isReady, userEntryId, standings, rivalsData, liveGw, bootstrap]);

  return useMemo(() => {
    return includedEntryIds.flatMap((entryId) => {
      const standing = standingsByEntry.get(entryId);
      if (!standing) return [];
      const row = board.find((r) => r.entryId === entryId);
      return [{ entryId, standing, row }];
    });
  }, [includedEntryIds, standingsByEntry, board]);
}

function rowStats(row: RivalRow | undefined) {
  if (row === undefined) {
    return {
      livePoints: 0,
      captainMultiplier: 1,
      activeChip: null,
      transferHits: 0,
      benchPointsWasted: 0,
    };
  }
  return {
    livePoints: row.livePoints,
    captainMultiplier: row.captainMultiplier,
    activeChip: row.activeChip,
    transferHits: row.transferHits,
    benchPointsWasted: row.benchPointsWasted,
  };
}

function rowCaptain(row: RivalRow | undefined, lookups: BoardLookups) {
  const captainEl = row?.captainElement ?? null;
  if (captainEl === null) return { name: null, points: null };
  return {
    name: lookups.playerLookup?.get(captainEl)?.web_name ?? null,
    points: lookups.liveLookup?.get(captainEl)?.stats.total_points ?? null,
  };
}

interface RivalRowCellProps {
  orderedRow: OrderedRow;
  userEntryId: number;
  isErrored: boolean;
  lookups: BoardLookups;
}

function RivalRowCell({ orderedRow, userEntryId, isErrored, lookups }: RivalRowCellProps) {
  const router = useRouter();
  const { entryId, standing, row } = orderedRow;
  const isYou = entryId === userEntryId;
  const captain = rowCaptain(row, lookups);
  return (
    <RivalCell
      rank={standing.rank}
      managerName={standing.player_name}
      teamName={standing.entry_name}
      {...rowStats(row)}
      captainName={captain.name}
      captainPoints={isErrored ? null : captain.points}
      isYou={isYou}
      {...(isYou
        ? {}
        : {
            onPress: () =>
              router.push({
                pathname: '/h2h',
                params: { you: userEntryId, them: entryId },
              }),
          })}
    />
  );
}

interface RivalRowsProps {
  orderedRows: OrderedRow[];
  userEntryId: number;
  picksErrors: Map<number, Error>;
  lookups: BoardLookups;
}

function RivalRows({ orderedRows, userEntryId, picksErrors, lookups }: RivalRowsProps) {
  return (
    <YStack gap={10}>
      {orderedRows.length === 0 ? (
        <Card paddingHorizontal={16} paddingVertical={14}>
          <Text fontFamily="$body" fontSize={13} color="$colorMuted">
            No rival data yet — picks are still loading.
          </Text>
        </Card>
      ) : (
        orderedRows.map((orderedRow) => (
          <RivalRowCell
            key={orderedRow.entryId}
            orderedRow={orderedRow}
            userEntryId={userEntryId}
            isErrored={picksErrors.has(orderedRow.entryId)}
            lookups={lookups}
          />
        ))
      )}
    </YStack>
  );
}

function useDifferentialsPanelState(
  props: RivalsBoardProps,
  standingsByEntry: Map<number, FplLeagueStanding>
): DifferentialsPanelState {
  const { userEntryId, rivalEntryIds, userStanding, picksMap, picksErrors, userPicks } = props;
  const { locale } = useLocale();
  return useMemo(() => {
    const rivalStandings = rivalEntryIds
      .map((id) => standingsByEntry.get(id))
      .filter((s): s is FplLeagueStanding => s !== undefined);
    return selectDifferentialsPanelState(
      {
        userEntryId,
        userRank: userStanding.rank,
        rivalStandings,
        picksMap,
        picksErrors,
        userPicks,
      },
      locale
    );
  }, [
    userEntryId,
    rivalEntryIds,
    standingsByEntry,
    userStanding.rank,
    picksMap,
    picksErrors,
    userPicks,
    locale,
  ]);
}

export function RivalsBoardSection(props: RivalsBoardProps) {
  const { leagueName, leagueSize, isWholeLeague, userEntryId, standings } = props;
  const { picksErrors, liveGw, bootstrap, currentGw } = props;

  const standingsByEntry = useMemo(() => {
    const map = new Map<number, FplLeagueStanding>();
    for (const s of standings) map.set(s.entry, s);
    return map;
  }, [standings]);

  const lookups = useBoardLookups(bootstrap, liveGw);

  const meta = useMemo(() => {
    const parts = [leagueName, `${leagueSize} managers`, `GW${currentGw ?? '—'}`];
    if (isWholeLeague) parts.push('Whole league shown');
    return parts.join(' · ');
  }, [leagueName, leagueSize, isWholeLeague, currentGw]);

  const isReady = liveGw !== null && bootstrap !== null;

  const orderedRows = useOrderedRows(props, standingsByEntry, isReady);
  const differentialsState = useDifferentialsPanelState(props, standingsByEntry);

  return (
    <Screen testID="screen-rivals">
      <Header title="Rivals" meta={meta} />

      {!isReady ? (
        <LiveDataNotice isFailed={props.isLiveDataFailed} onRetry={props.onRetryLiveData} />
      ) : null}

      <RivalRows
        orderedRows={orderedRows}
        userEntryId={userEntryId}
        picksErrors={picksErrors}
        lookups={lookups}
      />

      <DifferentialsSection state={differentialsState} lookups={lookups} />

      <FNote>Live GW points refresh every 60s. Bonus shown is provisional until confirmed.</FNote>
    </Screen>
  );
}
