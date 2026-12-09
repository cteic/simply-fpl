import { describe, expect, it } from 'vitest';

import { decodePerformance, SeasonIndex, TOP_SCORERS_PER_GAMEWEEK } from './season-index';
import { SEASON_RETRIEVAL_INDEX } from './season-retriever-singleton';
import { COHORT_KEYS } from './types';

/**
 * Invariants of the committed artifact.
 *
 * `scripts/build-retrieval-index.mjs` only reshapes fields, so it carries no
 * unit tests of its own. These assertions are what would fail if a
 * regeneration dropped a gameweek, reordered the tuple columns or pointed a
 * performance row at a player the bootstrap does not list.
 */
describe('the committed season retrieval index', () => {
  const index = new SeasonIndex(SEASON_RETRIEVAL_INDEX);

  it('covers all 38 gameweeks of the archived season', () => {
    expect(SEASON_RETRIEVAL_INDEX.season).toBe('2025-26');
    expect(index.gameweeks).toHaveLength(38);
    expect(index.gameweeks[0]).toBe(1);
    expect(index.gameweeks[37]).toBe(38);
  });

  it('holds a player, team and event table', () => {
    expect(SEASON_RETRIEVAL_INDEX.teams).toHaveLength(20);
    expect(SEASON_RETRIEVAL_INDEX.events).toHaveLength(38);
    expect(index.playerCount).toBeGreaterThan(700);
  });

  it('names all four positions', () => {
    expect(Object.values(SEASON_RETRIEVAL_INDEX.positions).sort()).toEqual([
      'Defender',
      'Forward',
      'Goalkeeper',
      'Midfielder',
    ]);
  });

  it('drops rows that record nothing at all', () => {
    for (const tuple of SEASON_RETRIEVAL_INDEX.performances) {
      const perf = decodePerformance(tuple);
      const recorded =
        perf.minutes +
        Math.abs(perf.points) +
        perf.goals +
        perf.assists +
        perf.cleanSheets +
        perf.goalsConceded +
        perf.saves +
        perf.bonus +
        Math.abs(perf.bps) +
        perf.yellowCards +
        perf.redCards;
      expect(recorded).toBeGreaterThan(0);
    }
  });

  it('keeps a zero-minute row that still carries a card and a deduction', () => {
    // An unused substitute can be booked. Player 218 in gameweek 22 has no
    // minutes, a yellow card and minus one point, which is a real fact.
    const chunk = index.playerGameweekChunk(218, 22);
    expect(chunk).not.toBeNull();
    expect(chunk?.text).toContain('scored -1 points in gameweek 22');
    expect(chunk?.text).toContain('1 yellow card');
    expect(chunk?.text).toContain('0 minutes');
  });

  it('counts season appearances from minutes rather than rows', () => {
    // The booked substitute above has a row but did not appear.
    const season = index.playerSeasonChunk(218);
    const perfRows = SEASON_RETRIEVAL_INDEX.performances
      .map(decodePerformance)
      .filter((perf) => perf.playerId === 218);
    const played = perfRows.filter((perf) => perf.minutes > 0).length;
    expect(perfRows.length).toBeGreaterThan(played);
    expect(season?.text).toContain(`${played} gameweeks played`);
  });

  it('holds no cohort rows for the duplicated legendary cohort', () => {
    const cohorts = new Set(SEASON_RETRIEVAL_INDEX.cohortScores.map((score) => score.cohort));
    expect([...cohorts].sort()).toEqual(['overall', 'top_100k', 'top_10k', 'top_1k']);
  });

  it('records both clubs on a fixture so an away result is findable', () => {
    const fixtures = index.fixtureChunks(12);
    for (const chunk of fixtures) {
      expect(chunk.metadata.teamId).not.toBeNull();
      expect(chunk.metadata.awayTeamId).not.toBeNull();
    }
  });

  it('points every performance at a player the index knows', () => {
    const unknown = SEASON_RETRIEVAL_INDEX.performances
      .map(decodePerformance)
      .filter((perf) => index.player(perf.playerId) === null);
    expect(unknown).toEqual([]);
  });

  it('keeps every performance inside the covered gameweeks', () => {
    const covered = new Set(index.gameweeks);
    const strays = SEASON_RETRIEVAL_INDEX.performances
      .map(decodePerformance)
      .filter((perf) => !covered.has(perf.gameweek));
    expect(strays).toEqual([]);
  });

  it('decodes a tuple into the columns the generator wrote', () => {
    const tuple = [430, 12, 90, 2, 0, 0, 0, 1, 0, 0, 2, 0, 0] as const;
    expect(decodePerformance(tuple)).toEqual({
      playerId: 430,
      gameweek: 12,
      minutes: 90,
      points: 2,
      goals: 0,
      assists: 0,
      cleanSheets: 0,
      goalsConceded: 1,
      saves: 0,
      bonus: 0,
      bps: 2,
      yellowCards: 0,
      redCards: 0,
    });
  });

  it('holds one fixture per match with both clubs listed', () => {
    expect(SEASON_RETRIEVAL_INDEX.fixtures).toHaveLength(380);
    const teamIds = new Set(SEASON_RETRIEVAL_INDEX.teams.map((team) => team.id));
    for (const fixture of SEASON_RETRIEVAL_INDEX.fixtures) {
      expect(teamIds.has(fixture.homeTeamId)).toBe(true);
      expect(teamIds.has(fixture.awayTeamId)).toBe(true);
    }
  });

  it('holds cohort scores only for the known cohort keys', () => {
    expect(SEASON_RETRIEVAL_INDEX.cohortScores.length).toBeGreaterThan(0);
    for (const score of SEASON_RETRIEVAL_INDEX.cohortScores) {
      expect(COHORT_KEYS).toContain(score.cohort);
      expect(score.sampleSize).toBeGreaterThan(0);
    }
  });

  it('ranks a gameweek deterministically, naming the configured number of players', () => {
    const first = index.gameweekTopScorersChunk(12);
    const second = index.gameweekTopScorersChunk(12);
    expect(first?.text).toBe(second?.text);
    const positions = first?.text.match(/\d+\.\s/g) ?? [];
    expect(positions).toHaveLength(TOP_SCORERS_PER_GAMEWEEK);
  });

  it('renders no chunk for a player and gameweek pair that has no row', () => {
    expect(index.playerGameweekChunk(430, 45)).toBeNull();
    expect(index.playerGameweekChunk(999_999, 12)).toBeNull();
  });

  it('builds a lexical corpus small enough to scan per request', () => {
    // The ~11,000 player-gameweek rows are reached by key, never by scan.
    expect(index.lexicalCorpus().length).toBeLessThan(index.allChunks().length / 4);
  });
});
