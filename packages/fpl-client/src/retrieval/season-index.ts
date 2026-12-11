import {
  cohortGameweekChunk,
  fixtureChunk,
  gameweekSummaryChunk,
  playerGameweekChunk,
  playerSeasonChunk,
  positionName,
  teamSeasonChunk,
  type PlayerContext,
  type PlayerSeasonTotals,
} from './chunk-text';
import {
  clubGameweekTopScorersChunk,
  gameweekTopScorersChunk,
  type TopScorerEntry,
} from './top-scorer-chunks';
import type {
  IndexedPlayer,
  Performance,
  PerformanceTuple,
  RetrievalChunk,
  SeasonRetrievalIndex,
} from './types';

export function decodePerformance(tuple: PerformanceTuple): Performance {
  const [
    playerId,
    gameweek,
    minutes,
    points,
    goals,
    assists,
    cleanSheets,
    goalsConceded,
    saves,
    bonus,
    bps,
    yellowCards,
    redCards,
  ] = tuple;
  return {
    playerId,
    gameweek,
    minutes,
    points,
    goals,
    assists,
    cleanSheets,
    goalsConceded,
    saves,
    bonus,
    bps,
    yellowCards,
    redCards,
  };
}

/** How many players a gameweek's top-scorer chunk names. */
export const TOP_SCORERS_PER_GAMEWEEK = 10;

function performanceKey(playerId: number, gameweek: number): string {
  return `${playerId}:${gameweek}`;
}

/**
 * Read model over the committed artifact.
 *
 * Built once per process and held by the caller: it walks every performance row
 * to build its maps, which is cheap for ~11k rows but not something to repeat
 * per request.
 */
export class SeasonIndex {
  readonly season: string;
  readonly gameweeks: readonly number[];

  private readonly artifact: SeasonRetrievalIndex;
  private readonly playersById = new Map<number, IndexedPlayer>();
  private readonly teamNamesById = new Map<number, string>();
  private readonly performanceByKey = new Map<string, Performance>();
  private readonly performancesByGameweek = new Map<number, Performance[]>();
  private readonly performancesByPlayer = new Map<number, Performance[]>();

  constructor(artifact: SeasonRetrievalIndex) {
    this.artifact = artifact;
    this.season = artifact.season;
    this.gameweeks = artifact.gameweeks;

    for (const player of artifact.players) {
      this.playersById.set(player.id, player);
    }
    for (const team of artifact.teams) {
      this.teamNamesById.set(team.id, team.name);
    }
    for (const tuple of artifact.performances) {
      const perf = decodePerformance(tuple);
      this.performanceByKey.set(performanceKey(perf.playerId, perf.gameweek), perf);
      const byGw = this.performancesByGameweek.get(perf.gameweek);
      if (byGw === undefined) this.performancesByGameweek.set(perf.gameweek, [perf]);
      else byGw.push(perf);
      const byPlayer = this.performancesByPlayer.get(perf.playerId);
      if (byPlayer === undefined) this.performancesByPlayer.set(perf.playerId, [perf]);
      else byPlayer.push(perf);
    }
  }

  get raw(): SeasonRetrievalIndex {
    return this.artifact;
  }

  get playerCount(): number {
    return this.playersById.size;
  }

  get performanceCount(): number {
    return this.performanceByKey.size;
  }

  player(playerId: number): IndexedPlayer | null {
    return this.playersById.get(playerId) ?? null;
  }

  teamName(teamId: number): string {
    return this.teamNamesById.get(teamId) ?? 'an unknown club';
  }

  players(): readonly IndexedPlayer[] {
    return this.artifact.players;
  }

  private contextFor(player: IndexedPlayer): PlayerContext {
    return {
      player,
      teamName: this.teamName(player.teamId),
      positionName: positionName(this.artifact, player.positionId),
      season: this.season,
    };
  }

  /** The exact (player, gameweek) lookup. Returns null when the pair has no row. */
  playerGameweekChunk(playerId: number, gameweek: number): RetrievalChunk | null {
    const player = this.playersById.get(playerId);
    const perf = this.performanceByKey.get(performanceKey(playerId, gameweek));
    if (player === undefined || perf === undefined) return null;
    return playerGameweekChunk(perf, this.contextFor(player));
  }

  playerSeasonChunk(playerId: number): RetrievalChunk | null {
    const player = this.playersById.get(playerId);
    if (player === undefined) return null;
    const rows = this.performancesByPlayer.get(playerId) ?? [];
    const totals: PlayerSeasonTotals = {
      // Rows, not appearances: a booked substitute has a row and no minutes.
      appearances: rows.filter((row) => row.minutes > 0).length,
      minutes: 0,
      goals: 0,
      assists: 0,
      cleanSheets: 0,
      bonus: 0,
      points: 0,
      bestGameweek: null,
    };
    for (const row of rows) {
      totals.minutes += row.minutes;
      totals.goals += row.goals;
      totals.assists += row.assists;
      totals.cleanSheets += row.cleanSheets;
      totals.bonus += row.bonus;
      totals.points += row.points;
      if (totals.bestGameweek === null || row.points > totals.bestGameweek.points) {
        totals.bestGameweek = { gameweek: row.gameweek, points: row.points };
      }
    }
    return playerSeasonChunk(totals, this.contextFor(player));
  }

  gameweekSummaryChunk(gameweek: number): RetrievalChunk | null {
    const event = this.artifact.events.find((candidate) => candidate.gameweek === gameweek);
    if (event === undefined) return null;
    return gameweekSummaryChunk(event, this.season);
  }

  gameweekTopScorersChunk(gameweek: number): RetrievalChunk | null {
    const rows = this.performancesByGameweek.get(gameweek);
    if (rows === undefined) return null;
    // Ties break on the lower player id so a regenerated index ranks the same way.
    const ranked = [...rows]
      .sort((a, b) => b.points - a.points || a.playerId - b.playerId)
      .slice(0, TOP_SCORERS_PER_GAMEWEEK);
    const entries: TopScorerEntry[] = [];
    for (const row of ranked) {
      const player = this.playersById.get(row.playerId);
      if (player === undefined) continue;
      entries.push({
        playerId: player.id,
        teamId: player.teamId,
        playerName: player.webName,
        teamName: this.teamName(player.teamId),
        positionName: positionName(this.artifact, player.positionId),
        points: row.points,
      });
    }
    return gameweekTopScorersChunk(gameweek, entries, this.season);
  }

  /**
   * One club's top scorers in a gameweek.
   *
   * Ranks the club's own squad rather than slicing the league table, so the
   * answer names a player who actually plays for them.
   */
  clubGameweekTopScorersChunk(teamId: number, gameweek: number): RetrievalChunk | null {
    const rows = this.performancesByGameweek.get(gameweek);
    const team = this.artifact.teams.find((candidate) => candidate.id === teamId);
    if (rows === undefined || team === undefined) return null;
    const entries: TopScorerEntry[] = [];
    for (const row of [...rows].sort((a, b) => b.points - a.points || a.playerId - b.playerId)) {
      const player = this.playersById.get(row.playerId);
      if (player?.teamId !== teamId) continue;
      if (entries.length >= TOP_SCORERS_PER_GAMEWEEK) break;
      entries.push({
        playerId: player.id,
        teamId: player.teamId,
        playerName: player.webName,
        teamName: team.name,
        positionName: positionName(this.artifact, player.positionId),
        points: row.points,
      });
    }
    return clubGameweekTopScorersChunk({
      gameweek,
      clubName: team.name,
      entries,
      season: this.season,
    });
  }

  cohortGameweekChunks(gameweek: number | null): RetrievalChunk[] {
    return this.artifact.cohortScores
      .filter((score) => gameweek === null || score.gameweek === gameweek)
      .map((score) => cohortGameweekChunk(score, this.season));
  }

  fixtureChunks(gameweek: number | null): RetrievalChunk[] {
    return this.artifact.fixtures
      .filter((fixture) => gameweek === null || fixture.gameweek === gameweek)
      .map((fixture) =>
        fixtureChunk(fixture, {
          homeName: this.teamName(fixture.homeTeamId),
          awayName: this.teamName(fixture.awayTeamId),
          season: this.season,
        })
      );
  }

  teamSeasonChunks(): RetrievalChunk[] {
    return this.artifact.teams.map((team) => {
      const squad = this.artifact.players.filter((player) => player.teamId === team.id);
      let top: { name: string; points: number } | null = null;
      for (const player of squad) {
        if (top === null || player.seasonPoints > top.points) {
          top = { name: player.webName, points: player.seasonPoints };
        }
      }
      return teamSeasonChunk(team, {
        squadSize: squad.length,
        topPlayer: top,
        season: this.season,
      });
    });
  }

  /**
   * Every chunk the index can produce.
   *
   * Used by the eval and by the lexical fallback's corpus build, not on the
   * request path: rendering all of them allocates ~12,800 strings.
   */
  allChunks(): RetrievalChunk[] {
    const chunks: RetrievalChunk[] = [];
    for (const tuple of this.artifact.performances) {
      const perf = decodePerformance(tuple);
      const chunk = this.playerGameweekChunk(perf.playerId, perf.gameweek);
      if (chunk !== null) chunks.push(chunk);
    }
    for (const player of this.artifact.players) {
      const chunk = this.playerSeasonChunk(player.id);
      if (chunk !== null) chunks.push(chunk);
    }
    for (const gameweek of this.gameweeks) {
      const summary = this.gameweekSummaryChunk(gameweek);
      if (summary !== null) chunks.push(summary);
      const top = this.gameweekTopScorersChunk(gameweek);
      if (top !== null) chunks.push(top);
    }
    chunks.push(...this.fixtureChunks(null));
    chunks.push(...this.cohortGameweekChunks(null));
    chunks.push(...this.teamSeasonChunks());
    return chunks;
  }

  /**
   * The chunks the lexical fallback scans when a question resolves no key.
   *
   * Deliberately excludes the ~11,000 player-gameweek rows: those are only ever
   * reached by key, and scanning them would make every vague question slow
   * without making it more accurate.
   */
  lexicalCorpus(): RetrievalChunk[] {
    const chunks: RetrievalChunk[] = [];
    for (const player of this.artifact.players) {
      const chunk = this.playerSeasonChunk(player.id);
      if (chunk !== null) chunks.push(chunk);
    }
    for (const gameweek of this.gameweeks) {
      const summary = this.gameweekSummaryChunk(gameweek);
      if (summary !== null) chunks.push(summary);
      const top = this.gameweekTopScorersChunk(gameweek);
      if (top !== null) chunks.push(top);
    }
    chunks.push(...this.fixtureChunks(null));
    chunks.push(...this.cohortGameweekChunks(null));
    chunks.push(...this.teamSeasonChunks());
    return chunks;
  }
}
