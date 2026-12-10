import { chunkId } from './chunk-text';
import type { RetrievalChunk } from './types';

/**
 * Chunks that rank a gameweek's scorers.
 *
 * These are the precomputed aggregates. "Who scored most in gameweek 12" is a
 * maximum over 755 rows, so no single performance chunk holds the answer;
 * ranking once at build time puts it in one retrievable place.
 */

export interface TopScorerEntry {
  playerId: number;
  teamId: number;
  playerName: string;
  teamName: string;
  positionName: string;
  points: number;
}

/**
 * A precomputed aggregate.
 *
 * "Who scored most in gameweek 12" is a maximum over 755 rows, so no
 * single-performance chunk contains the answer. Ranking the gameweek once at
 * build time puts the answer in one retrievable place.
 */
export function gameweekTopScorersChunk(
  gameweek: number,
  entries: readonly TopScorerEntry[],
  season: string
): RetrievalChunk {
  const listed = entries
    .map(
      (entry, position) =>
        `${position + 1}. ${entry.playerName} (${entry.positionName}, ${entry.teamName}) ${entry.points} points`
    )
    .join('; ');
  const top = entries[0];
  const lead =
    top === undefined
      ? `No player scored in gameweek ${gameweek}.`
      : `The highest-scoring player in gameweek ${gameweek} of the ${season} season was ` +
        `${top.playerName} (${top.positionName}, ${top.teamName}) with ${top.points} points.`;
  return {
    id: chunkId('gameweek-top-scorers', gameweek),
    text: `${lead} Top scorers in gameweek ${gameweek}: ${listed}.`,
    metadata: {
      kind: 'gameweek-top-scorers',
      season,
      gameweek,
      playerId: top?.playerId ?? null,
      playerName: top?.playerName ?? null,
      teamId: null,
      teamName: null,
      awayTeamId: null,
      cohort: null,
    },
  };
}

/**
 * One club's highest scorers in a gameweek.
 *
 * Separate from the league-wide ranking because a club's best player is often
 * nowhere near the overall top ten, so answering "who was Burnley's top scorer"
 * from the league list names someone who does not play for Burnley.
 */
export interface ClubTopScorers {
  gameweek: number;
  clubName: string;
  entries: readonly TopScorerEntry[];
  season: string;
}

export function clubGameweekTopScorersChunk({
  gameweek,
  clubName,
  entries,
  season,
}: ClubTopScorers): RetrievalChunk {
  const top = entries[0];
  const listed = entries
    .map((entry, position) => `${position + 1}. ${entry.playerName} ${entry.points} points`)
    .join('; ');
  const lead =
    top === undefined
      ? `No ${clubName} player recorded a score in gameweek ${gameweek}.`
      : `${clubName}'s highest-scoring player in gameweek ${gameweek} of the ${season} ` +
        `season was ${top.playerName} (${top.positionName}) with ${top.points} points.`;
  return {
    id: chunkId('club-gameweek-top-scorers', clubName.toLowerCase().replace(/\s+/g, '-'), gameweek),
    text: entries.length === 0 ? lead : `${lead} ${clubName} scorers: ${listed}.`,
    metadata: {
      kind: 'club-gameweek-top-scorers',
      season,
      gameweek,
      playerId: top?.playerId ?? null,
      playerName: top?.playerName ?? null,
      teamId: top?.teamId ?? null,
      teamName: clubName,
      awayTeamId: null,
      cohort: null,
    },
  };
}
