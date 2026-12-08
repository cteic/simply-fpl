import type { FplPlayer } from '@simplyfpl/types';

export type StatusChangeType = 'newly_flagged' | 'upgraded' | 'ruled_out';

export interface PlayerStatusChange {
  playerId: number;
  playerName: string;
  teamId: number;
  changeType: StatusChangeType;
  news: string;
  chanceOfPlaying: number | null;
}

export type PlayerStatusSnapshot = Record<
  string,
  {
    status: string | undefined;
    news: string;
    chance: number | null;
  }
>;

const UNAVAILABLE_STATUSES = new Set(['i', 's', 'n', 'u']);

function isUnavailable(status: string | undefined, chance: number | null): boolean {
  if (status && UNAVAILABLE_STATUSES.has(status)) return true;
  if (chance === 0) return true;
  return false;
}

function isFlagged(status: string | undefined, news: string, chance: number | null): boolean {
  if (isUnavailable(status, chance)) return true;
  if (status === 'd') return true;
  if (news.length > 0) return true;
  return false;
}

export function buildSnapshot(players: FplPlayer[]): PlayerStatusSnapshot {
  const snap: PlayerStatusSnapshot = {};
  for (const p of players) {
    snap[String(p.id)] = {
      status: p.status,
      news: p.news,
      chance: p.chance_of_playing_next_round,
    };
  }
  return snap;
}

function buildChange(player: FplPlayer, changeType: StatusChangeType): PlayerStatusChange {
  return {
    playerId: player.id,
    playerName: player.web_name,
    teamId: player.team,
    changeType,
    news: player.news,
    chanceOfPlaying: player.chance_of_playing_next_round,
  };
}

function hasChanceImproved(currChance: number | null, prevChance: number | null): boolean {
  return currChance !== null && (prevChance === null || currChance > prevChance);
}

function classifyStatusChange(
  player: FplPlayer,
  prevEntry: PlayerStatusSnapshot[string]
): StatusChangeType | null {
  const isCurrUnavailable = isUnavailable(player.status, player.chance_of_playing_next_round);
  const isPrevUnavailable = isUnavailable(prevEntry.status, prevEntry.chance);

  if (isCurrUnavailable) {
    return isPrevUnavailable ? null : 'ruled_out';
  }

  const isCurrFlagged = isFlagged(player.status, player.news, player.chance_of_playing_next_round);
  const isPrevFlagged = isFlagged(prevEntry.status, prevEntry.news, prevEntry.chance);

  if (isCurrFlagged && !isPrevFlagged) {
    return 'newly_flagged';
  }

  if (
    isCurrFlagged &&
    isPrevFlagged &&
    !isPrevUnavailable &&
    hasChanceImproved(player.chance_of_playing_next_round, prevEntry.chance)
  ) {
    return 'upgraded';
  }
  return null;
}

export function detectPlayerStatusChanges(
  prev: PlayerStatusSnapshot,
  current: FplPlayer[]
): PlayerStatusChange[] {
  const changes: PlayerStatusChange[] = [];

  for (const player of current) {
    const prevEntry = prev[String(player.id)];

    if (!prevEntry) continue;

    const changeType = classifyStatusChange(player, prevEntry);
    if (changeType) {
      changes.push(buildChange(player, changeType));
    }
  }

  return changes;
}
