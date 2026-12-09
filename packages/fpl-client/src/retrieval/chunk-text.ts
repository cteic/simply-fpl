import { formatPrice } from '../price-changes';
import type {
  ChunkKind,
  IndexedCohortScore,
  IndexedEvent,
  IndexedFixture,
  IndexedPlayer,
  IndexedTeam,
  Performance,
  RetrievalChunk,
  SeasonRetrievalIndex,
} from './types';

/**
 * Text shaping for retrieval.
 *
 * Each chunk reads as one self-contained sentence naming its subject, its
 * gameweek and its numbers. A slice of raw JSON would carry the same figures
 * but none of the words a question uses, so the model has to be told what
 * `element_type: 4` means instead of reading "Forward".
 */

const COHORT_LABELS: Readonly<Record<string, string>> = {
  overall: 'overall (all managers)',
  top_100k: 'top 100k',
  top_10k: 'top 10k',
  top_1k: 'top 1k',
};

function cohortLabel(cohort: string): string {
  return COHORT_LABELS[cohort] ?? cohort;
}

export function chunkId(kind: ChunkKind, ...parts: (number | string)[]): string {
  return [kind, ...parts].join(':');
}

/** Only the stat lines that actually happened, so the text stays readable. */
const STAT_LABELS: readonly {
  read: (perf: Performance) => number;
  one: string;
  many: string;
}[] = [
  { read: (p) => p.goals, one: 'goal', many: 'goals' },
  { read: (p) => p.assists, one: 'assist', many: 'assists' },
  { read: (p) => p.cleanSheets, one: 'clean sheet', many: 'clean sheets' },
  { read: (p) => p.saves, one: 'save', many: 'saves' },
  { read: (p) => p.goalsConceded, one: 'conceded', many: 'conceded' },
  { read: (p) => p.bonus, one: 'bonus', many: 'bonus' },
  { read: (p) => p.yellowCards, one: 'yellow card', many: 'yellow cards' },
  { read: (p) => p.redCards, one: 'red card', many: 'red cards' },
];

function statPhrases(perf: Performance): string[] {
  const parts: string[] = [`${perf.minutes} minutes`];
  for (const label of STAT_LABELS) {
    const value = label.read(perf);
    if (value > 0) parts.push(`${value} ${value === 1 ? label.one : label.many}`);
  }
  parts.push(`${perf.bps} BPS`);
  return parts;
}

export interface PlayerContext {
  player: IndexedPlayer;
  teamName: string;
  positionName: string;
  season: string;
}

export function playerGameweekChunk(perf: Performance, context: PlayerContext): RetrievalChunk {
  const { player, teamName, positionName, season } = context;
  const points = `${perf.points} ${perf.points === 1 ? 'point' : 'points'}`;
  // Price and ownership are a single snapshot taken when the season was
  // archived, not the value during this gameweek, so they are labelled as such.
  // Stating them bare alongside a gameweek's stats reads as the price that week.
  const text =
    `${player.fullName} (${player.webName}), ${positionName} for ${teamName}, ` +
    `scored ${points} in gameweek ${perf.gameweek} of the ${season} season: ` +
    `${statPhrases(perf).join(', ')}. ` +
    `His price and ownership when the ${season} season was archived were ` +
    `${formatPrice(player.costTenths)} and ${player.ownershipPercent}%; the archive does ` +
    `not record what they were during gameweek ${perf.gameweek}.`;
  return {
    id: chunkId('player-gameweek', player.id, perf.gameweek),
    text,
    metadata: {
      kind: 'player-gameweek',
      season,
      gameweek: perf.gameweek,
      playerId: player.id,
      playerName: player.webName,
      teamId: player.teamId,
      teamName,
      awayTeamId: null,
      cohort: null,
    },
  };
}

export interface PlayerSeasonTotals {
  appearances: number;
  minutes: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  bonus: number;
  points: number;
  bestGameweek: { gameweek: number; points: number } | null;
}

export function playerSeasonChunk(
  totals: PlayerSeasonTotals,
  context: PlayerContext
): RetrievalChunk {
  const { player, teamName, positionName, season } = context;
  const best =
    totals.bestGameweek === null
      ? ''
      : ` Best gameweek: ${totals.bestGameweek.points} points in gameweek ${totals.bestGameweek.gameweek}.`;
  const text =
    `${player.fullName} (${player.webName}), ${positionName} for ${teamName}, ` +
    `totalled ${player.seasonPoints} points across the ${season} season from ` +
    `${totals.appearances} gameweeks played: ${totals.goals} goals, ${totals.assists} assists, ` +
    `${totals.cleanSheets} clean sheets, ${totals.bonus} bonus, ${totals.minutes} minutes. ` +
    `Price ${formatPrice(player.costTenths)}, owned by ${player.ownershipPercent}%.${best}`;
  return {
    id: chunkId('player-season', player.id),
    text,
    metadata: {
      kind: 'player-season',
      season,
      gameweek: null,
      playerId: player.id,
      playerName: player.webName,
      teamId: player.teamId,
      teamName,
      awayTeamId: null,
      cohort: null,
    },
  };
}

export function gameweekSummaryChunk(event: IndexedEvent, season: string): RetrievalChunk {
  const text =
    `Gameweek ${event.gameweek} of the ${season} season had a deadline of ${event.deadlineTime}. ` +
    `The average manager score was ${event.averageScore} points and the highest score by any ` +
    `manager was ${event.highestScore} points.`;
  return {
    id: chunkId('gameweek-summary', event.gameweek),
    text,
    metadata: {
      kind: 'gameweek-summary',
      season,
      gameweek: event.gameweek,
      playerId: null,
      playerName: null,
      teamId: null,
      teamName: null,
      awayTeamId: null,
      cohort: null,
    },
  };
}

export interface FixtureNames {
  homeName: string;
  awayName: string;
  season: string;
}

/**
 * Both clubs in a fixture, so a search for one finds it either way round.
 *
 * `teamId` alone held the home club, which made every away fixture invisible to
 * a single-club lookup: "the Burnley result in GW33" could not return the
 * fixture Burnley played away.
 */
export interface FixtureTeams {
  homeTeamId: number;
  awayTeamId: number;
}

export function fixtureChunk(
  fixture: IndexedFixture,
  { homeName, awayName, season }: FixtureNames
): RetrievalChunk {
  const result =
    fixture.homeScore === null || fixture.awayScore === null
      ? `${homeName} against ${awayName} was not played`
      : `${homeName} ${fixture.homeScore}-${fixture.awayScore} ${awayName}`;
  const text =
    `In gameweek ${fixture.gameweek} of the ${season} season, ${result} ` +
    `(kick-off ${fixture.kickoffTime}).`;
  return {
    id: chunkId('fixture', fixture.id),
    text,
    metadata: {
      kind: 'fixture',
      season,
      gameweek: fixture.gameweek,
      playerId: null,
      playerName: null,
      teamId: fixture.homeTeamId,
      teamName: homeName,
      awayTeamId: fixture.awayTeamId,
      cohort: null,
    },
  };
}

export function cohortGameweekChunk(score: IndexedCohortScore, season: string): RetrievalChunk {
  const text =
    `In gameweek ${score.gameweek} of the ${season} season, managers in the ` +
    `${cohortLabel(score.cohort)} cohort averaged ${score.mean} points ` +
    `(median ${score.median}, 10th percentile ${score.p10}, 90th percentile ${score.p90}, ` +
    `range ${score.min} to ${score.max}) from a sample of ${score.sampleSize} managers.`;
  return {
    id: chunkId('cohort-gameweek', score.cohort, score.gameweek),
    text,
    metadata: {
      kind: 'cohort-gameweek',
      season,
      gameweek: score.gameweek,
      playerId: null,
      playerName: null,
      teamId: null,
      teamName: null,
      awayTeamId: null,
      cohort: score.cohort,
    },
  };
}

export interface TeamSeasonFacts {
  squadSize: number;
  topPlayer: { name: string; points: number } | null;
  season: string;
}

export function teamSeasonChunk(
  team: IndexedTeam,
  { squadSize, topPlayer, season }: TeamSeasonFacts
): RetrievalChunk {
  const best =
    topPlayer === null
      ? ''
      : ` Their highest-scoring FPL asset was ${topPlayer.name} on ${topPlayer.points} points.`;
  const text =
    `${team.name} (${team.shortName}) fielded ${squadSize} FPL-listed players in the ` +
    `${season} season.${best}`;
  return {
    id: chunkId('team-season', team.id),
    text,
    metadata: {
      kind: 'team-season',
      season,
      gameweek: null,
      playerId: null,
      playerName: null,
      teamId: team.id,
      teamName: team.name,
      awayTeamId: null,
      cohort: null,
    },
  };
}

export function positionName(index: SeasonRetrievalIndex, positionId: number): string {
  return index.positions[String(positionId)] ?? 'Player';
}
