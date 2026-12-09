import type { SeasonIndex } from './season-index';
import type { ResolvedQuery, RetrievalChunk } from './types';

/**
 * Selecting chunks the question's slots name directly.
 *
 * This is the half of retrieval that makes an answer about gameweek 12 come
 * from gameweek 12. Each selector handles one shape of question and reports
 * whether it found a keyed hit, which is what separates `exact` confidence
 * from mere text overlap.
 */

/** Scores are relative weights for ordering, not probabilities. */
const SCORE_EXACT_PLAYER_GAMEWEEK = 100;
const SCORE_FIXTURE_BOTH_CLUBS = 95;
const SCORE_TOP_SCORERS = 90;
const SCORE_COHORT = 85;
const SCORE_GAMEWEEK_SUMMARY = 80;
const SCORE_PLAYER_SEASON = 70;
const SCORE_FIXTURE = 60;

const MAX_FIXTURES_PER_QUERY = 10;

export interface Candidate {
  chunk: RetrievalChunk;
  score: number;
  matchedOn: string;
}

export type CandidateSink = (candidate: Candidate) => void;

/**
 * A named player in a named gameweek: the one lookup the archive answers exactly.
 *
 * With more than one player and more than one gameweek named, the question
 * carries a pairing the parser does not track ("Salah in GW11 with Haaland in
 * GW12"). Every combination is therefore a candidate, but each player's first
 * row outranks any player's second, so a small `limit` returns one row per
 * named player rather than two rows for whichever player sorts first.
 */
function selectPlayerGameweeks(
  index: SeasonIndex,
  resolved: ResolvedQuery,
  push: CandidateSink
): boolean {
  let hasHit = false;
  for (const playerId of resolved.playerIds) {
    let rank = 0;
    for (const gameweek of resolved.gameweeks) {
      const chunk = index.playerGameweekChunk(playerId, gameweek);
      if (chunk === null) continue;
      hasHit = true;
      push({
        chunk,
        score: SCORE_EXACT_PLAYER_GAMEWEEK - rank,
        matchedOn: `player ${playerId} + gameweek ${gameweek}`,
      });
      rank += 1;
    }
  }
  return hasHit;
}

/** A named player with no gameweek, or one asked about over the whole season. */
function selectPlayerSeasons(
  index: SeasonIndex,
  resolved: ResolvedQuery,
  push: CandidateSink
): boolean {
  const isSeasonQuestion =
    resolved.gameweeks.length === 0 ||
    resolved.intents.includes('player-season-points') ||
    resolved.intents.includes('player-ownership') ||
    resolved.intents.includes('player-price');
  if (!isSeasonQuestion) return false;

  let hasHit = false;
  for (const playerId of resolved.playerIds) {
    const chunk = index.playerSeasonChunk(playerId);
    if (chunk === null) continue;
    hasHit = true;
    push({ chunk, score: SCORE_PLAYER_SEASON, matchedOn: `player ${playerId} season total` });
  }
  return hasHit;
}

/**
 * One club's own highest scorers in a gameweek.
 *
 * "Burnley's top scorer in GW12" is not answered by the league-wide top ten:
 * Burnley's best that week was outside it, so the league list names a player
 * at another club.
 */
function selectClubTopScorers(
  index: SeasonIndex,
  { teamIds, gameweek }: { teamIds: readonly number[]; gameweek: number },
  push: CandidateSink
): boolean {
  let hasHit = false;
  for (const teamId of teamIds) {
    const chunk = index.clubGameweekTopScorersChunk(teamId, gameweek);
    if (chunk === null) continue;
    hasHit = true;
    push({
      chunk,
      score: SCORE_TOP_SCORERS,
      matchedOn: `top scorers for team ${teamId} in gameweek ${gameweek}`,
    });
  }
  return hasHit;
}

function selectLeagueTopScorers(
  index: SeasonIndex,
  gameweek: number,
  push: CandidateSink
): boolean {
  const chunk = index.gameweekTopScorersChunk(gameweek);
  if (chunk === null) return false;
  push({ chunk, score: SCORE_TOP_SCORERS, matchedOn: `top scorers in gameweek ${gameweek}` });
  return true;
}

/**
 * The highest scorer of a named gameweek, or of a named club's season.
 *
 * Only gameweeks the question actually named: falling back to gameweek 1 would
 * answer a season-wide question with one arbitrary week, which reads as an
 * answer and is not one.
 */
function selectTopScorers(
  index: SeasonIndex,
  resolved: ResolvedQuery,
  push: CandidateSink
): boolean {
  if (!resolved.intents.includes('gameweek-top-scorers')) return false;

  let hasHit = false;
  for (const gameweek of resolved.gameweeks) {
    const isClubScoped = resolved.teamIds.length > 0;
    const hasFound = isClubScoped
      ? selectClubTopScorers(index, { teamIds: resolved.teamIds, gameweek }, push)
      : selectLeagueTopScorers(index, gameweek, push);
    if (hasFound) hasHit = true;
  }

  // "Highest scoring <club> player" is a season question about a squad.
  if (resolved.gameweeks.length > 0 || resolved.teamIds.length === 0) return hasHit;
  for (const chunk of index.teamSeasonChunks()) {
    const { teamId } = chunk.metadata;
    if (teamId === null || !resolved.teamIds.includes(teamId)) continue;
    hasHit = true;
    push({ chunk, score: SCORE_TOP_SCORERS, matchedOn: 'club season summary' });
  }
  return hasHit;
}

function selectCohorts(index: SeasonIndex, resolved: ResolvedQuery, push: CandidateSink): boolean {
  const isCohortQuestion =
    resolved.intents.includes('cohort-average') || resolved.cohorts.length > 0;
  if (!isCohortQuestion) return false;

  let hasHit = false;
  for (const gameweek of resolved.gameweeks) {
    for (const chunk of index.cohortGameweekChunks(gameweek)) {
      const { cohort } = chunk.metadata;
      const isWanted =
        resolved.cohorts.length === 0 || (cohort !== null && resolved.cohorts.includes(cohort));
      if (!isWanted) continue;
      hasHit = true;
      push({
        chunk,
        score: SCORE_COHORT,
        matchedOn: `cohort ${cohort ?? 'any'} in gameweek ${gameweek}`,
      });
    }
  }
  return hasHit;
}

/**
 * A gameweek's published average and highest manager score.
 *
 * A summary alongside a player lookup is context, not the answer, so it only
 * counts as a keyed hit when the question asked about the week itself.
 */
function selectGameweekSummaries(
  index: SeasonIndex,
  resolved: ResolvedQuery,
  push: CandidateSink
): boolean {
  const isAverageQuestion = resolved.intents.includes('gameweek-average');
  let hasHit = false;
  for (const gameweek of resolved.gameweeks) {
    const chunk = index.gameweekSummaryChunk(gameweek);
    if (chunk === null) continue;
    if (isAverageQuestion) hasHit = true;
    push({
      chunk,
      score: isAverageQuestion ? SCORE_GAMEWEEK_SUMMARY : SCORE_FIXTURE,
      matchedOn: `gameweek ${gameweek} summary`,
    });
  }
  return hasHit;
}

/**
 * Two clubs and a gameweek pin down one fixture.
 *
 * Reading the verb is then beside the point: "how did Burnley play Man City in
 * GW33" and "what was the Burnley result in GW33" want the same row.
 */
function selectFixturesBetweenClubs(
  index: SeasonIndex,
  resolved: ResolvedQuery,
  push: CandidateSink
): boolean {
  if (resolved.teamIds.length < 2 || resolved.gameweeks.length === 0) return false;

  let hasHit = false;
  for (const gameweek of resolved.gameweeks) {
    for (const chunk of index.fixtureChunks(gameweek)) {
      const { teamId, awayTeamId } = chunk.metadata;
      const isBothNamed =
        teamId !== null &&
        awayTeamId !== null &&
        resolved.teamIds.includes(teamId) &&
        resolved.teamIds.includes(awayTeamId);
      if (!isBothNamed) continue;
      hasHit = true;
      push({
        chunk,
        score: SCORE_FIXTURE_BOTH_CLUBS,
        matchedOn: `fixture between two named clubs in gameweek ${gameweek}`,
      });
    }
  }
  return hasHit;
}

/** One club's fixtures, when only one club was named. */
function selectFixturesByClub(
  index: SeasonIndex,
  resolved: ResolvedQuery,
  push: CandidateSink
): boolean {
  if (!resolved.intents.includes('fixture-result') || resolved.teamIds.length === 0) return false;

  const targets = resolved.gameweeks.length > 0 ? resolved.gameweeks : [null];
  let hasHit = false;
  for (const gameweek of targets) {
    const fixtures = index
      .fixtureChunks(gameweek)
      .filter((chunk) => {
        const { teamId, awayTeamId } = chunk.metadata;
        return (
          (teamId !== null && resolved.teamIds.includes(teamId)) ||
          (awayTeamId !== null && resolved.teamIds.includes(awayTeamId))
        );
      })
      .slice(0, MAX_FIXTURES_PER_QUERY);
    for (const chunk of fixtures) {
      hasHit = true;
      push({ chunk, score: SCORE_FIXTURE, matchedOn: 'fixture by team' });
    }
  }
  return hasHit;
}

const SELECTORS = [
  selectPlayerGameweeks,
  selectPlayerSeasons,
  selectTopScorers,
  selectCohorts,
  selectGameweekSummaries,
  selectFixturesBetweenClubs,
  selectFixturesByClub,
] as const;

/**
 * Run every selector, returning whether any of them matched on a key.
 *
 * All selectors run: a question can legitimately want a player's gameweek and
 * that gameweek's average together.
 */
export function selectKeyedChunks(
  index: SeasonIndex,
  resolved: ResolvedQuery,
  push: CandidateSink
): boolean {
  let hasKeyedHit = false;
  for (const select of SELECTORS) {
    if (select(index, resolved, push)) hasKeyedHit = true;
  }
  return hasKeyedHit;
}
