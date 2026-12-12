'use client';

import { useMemo } from 'react';

import { rivals } from '@simplyfpl/features';
import type {
  FplBootstrapStatic,
  FplEntryGameweekPicks,
  FplLeagueStanding,
  FplLiveGameweek,
} from '@simplyfpl/types';
import type { DifferentialPlayer } from '@simplyfpl/ui';

import { useFlipAnimation } from '@/hooks/use-flip-animation';

const { computeDifferentials, computeRivalsBoard } = rivals;

export type RivalsBoardRow = ReturnType<typeof computeRivalsBoard>[number];

export interface OrderedRivalRow {
  entryId: number;
  standing: FplLeagueStanding;
  row: RivalsBoardRow | undefined;
}

export function useRivalLookups(
  bootstrap: FplBootstrapStatic | null,
  liveGw: FplLiveGameweek | null
) {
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

export type RivalLookups = ReturnType<typeof useRivalLookups>;

export interface RivalsMetaInput {
  leagueName: string;
  leagueSize: number;
  isWholeLeague: boolean;
  currentGw: number | null;
}

export function useRivalsMeta({
  leagueName,
  leagueSize,
  isWholeLeague,
  currentGw,
}: RivalsMetaInput) {
  return useMemo(() => {
    const parts = [leagueName, `${leagueSize} managers`, `GW${currentGw ?? '—'}`];
    if (isWholeLeague) parts.push('Whole league shown');
    return parts.join(' · ');
  }, [leagueName, leagueSize, isWholeLeague, currentGw]);
}

interface OrderedRowsInput {
  userEntryId: number;
  rivalEntryIds: number[];
  standings: FplLeagueStanding[];
  standingsByEntry: Map<number, FplLeagueStanding>;
  picksMap: Map<number, FplEntryGameweekPicks>;
  liveGw: FplLiveGameweek | null;
  bootstrap: FplBootstrapStatic | null;
}

export function useOrderedRivalRows({
  userEntryId,
  rivalEntryIds,
  standings,
  standingsByEntry,
  picksMap,
  liveGw,
  bootstrap,
}: OrderedRowsInput): OrderedRivalRow[] {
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
    if (liveGw === null || bootstrap === null) return [];
    return computeRivalsBoard({
      userEntryId,
      leagueStandings: standings,
      rivalsData,
      liveGw,
      bootstrap,
    });
  }, [userEntryId, standings, rivalsData, liveGw, bootstrap]);

  return useMemo(() => {
    const rowByEntry = new Map(board.map((r) => [r.entryId, r]));
    const orderedIds = board.length > 0 ? board.map((r) => r.entryId) : includedEntryIds;
    return orderedIds.flatMap((entryId) => {
      const standing = standingsByEntry.get(entryId);
      if (!standing) return [];
      return [{ entryId, standing, row: rowByEntry.get(entryId) }];
    });
  }, [board, includedEntryIds, standingsByEntry]);
}

export function useRivalAbove(
  rivalEntryIds: number[],
  standingsByEntry: Map<number, FplLeagueStanding>,
  userRank: number
): FplLeagueStanding | undefined {
  return useMemo(() => {
    return [...rivalEntryIds]
      .map((id) => standingsByEntry.get(id))
      .filter((s): s is FplLeagueStanding => s !== undefined)
      .filter((s) => s.rank < userRank)
      .sort((a, b) => b.rank - a.rank)[0];
  }, [rivalEntryIds, standingsByEntry, userRank]);
}

function lookupPlayer(elementId: number, lookups: RivalLookups): DifferentialPlayer | null {
  const { playerLookup, teamLookup, liveLookup } = lookups;
  if (playerLookup === null || teamLookup === null) return null;
  const player = playerLookup.get(elementId);
  if (!player) return null;
  const team = teamLookup.get(player.team);
  const live = liveLookup?.get(elementId);
  return {
    id: elementId,
    name: player.web_name,
    teamShort: team?.short_name ?? '—',
    livePoints: live?.stats.total_points ?? 0,
  };
}

function toDifferentialPlayers(elementIds: number[], lookups: RivalLookups): DifferentialPlayer[] {
  return elementIds
    .map((elementId) => lookupPlayer(elementId, lookups))
    .filter((p): p is DifferentialPlayer => p !== null);
}

export function captainName(
  picks: FplEntryGameweekPicks | undefined,
  playerLookup: RivalLookups['playerLookup']
): string | null {
  if (!picks || playerLookup === null) return null;
  const cap = picks.picks.find((p) => p.is_captain);
  if (!cap) return null;
  return playerLookup.get(cap.element)?.web_name ?? null;
}

interface DifferentialsInput {
  userPicks: FplEntryGameweekPicks | null;
  rivalAbove: FplLeagueStanding | undefined;
  picksMap: Map<number, FplEntryGameweekPicks>;
  lookups: RivalLookups;
}

export function buildDifferentialsView({
  userPicks,
  rivalAbove,
  picksMap,
  lookups,
}: DifferentialsInput) {
  const rivalAbovePicks = rivalAbove ? picksMap.get(rivalAbove.entry) : undefined;
  const differentials =
    userPicks && rivalAbovePicks ? computeDifferentials(userPicks, rivalAbovePicks) : null;
  const yoursOnly = toDifferentialPlayers(differentials?.yoursOnly ?? [], lookups);
  const theirsOnly = toDifferentialPlayers(differentials?.theirsOnly ?? [], lookups);
  return { rivalAbovePicks, differentials, yoursOnly, theirsOnly };
}

export interface RivalsBoardData {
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
}

export function useRivalsBoardModel({
  leagueName,
  leagueSize,
  isWholeLeague,
  userEntryId,
  userStanding,
  standings,
  rivalEntryIds,
  picksMap,
  userPicks,
  liveGw,
  bootstrap,
  currentGw,
}: RivalsBoardData) {
  const standingsByEntry = useMemo(() => {
    const map = new Map<number, FplLeagueStanding>();
    for (const s of standings) map.set(s.entry, s);
    return map;
  }, [standings]);
  const lookups = useRivalLookups(bootstrap, liveGw);
  const meta = useRivalsMeta({ leagueName, leagueSize, isWholeLeague, currentGw });
  const isReady = liveGw !== null && bootstrap !== null;
  const orderedRows = useOrderedRivalRows({
    userEntryId,
    rivalEntryIds,
    standings,
    standingsByEntry,
    picksMap,
    liveGw,
    bootstrap,
  });
  const orderedKeys = useMemo(() => orderedRows.map((r) => r.entryId), [orderedRows]);
  const boardRef = useFlipAnimation(orderedKeys);
  const rivalAbove = useRivalAbove(rivalEntryIds, standingsByEntry, userStanding.rank);
  const differentialsView = buildDifferentialsView({ userPicks, rivalAbove, picksMap, lookups });

  return { lookups, meta, isReady, orderedRows, boardRef, rivalAbove, ...differentialsView };
}
