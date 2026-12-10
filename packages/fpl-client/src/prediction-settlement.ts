import type {
  CaptainOverUnderQuestion,
  CleanSheetQuestion,
  DifferentialQuestion,
  FplFixture,
  FplLeagueStanding,
  FplLiveElement,
  FplLiveGameweek,
  PredictionAnswers,
  PredictionManagerRef,
  PredictionOutcome,
  PredictionPlayerRef,
  PredictionQuestion,
  PredictionRound,
  PredictionSettlement,
} from '@simplyfpl/types';

import { PREDICTION_DEFENSIVE_ELEMENT_TYPES } from './predictions';

/** A gameweek counts towards a streak with this many correct answers. */
export const PREDICTION_STREAK_MIN_CORRECT = 3;

/** What `settleRound` reads, all as it stands when the gameweek is over. */
export interface PredictionResults {
  liveGw: FplLiveGameweek;
  /** The league table after the gameweek. `event_total` is each manager's score. */
  standings: FplLeagueStanding[];
  /** The gameweek's fixture list. A fixture no longer in it was postponed. */
  fixtures: FplFixture[];
}

type FixtureState = 'final' | 'pending' | 'postponed';

interface SettleContext {
  gwFixtures: Map<number, FplFixture>;
  live: Map<number, FplLiveElement>;
  standings: Map<number, FplLeagueStanding>;
}

/**
 * A fixture that is no longer in the gameweek was postponed. One that is there
 * but not `finished` still has provisional bonus points.
 */
function fixtureState(ctx: SettleContext, fixtureIds: number[]): FixtureState {
  const found = fixtureIds.map((id) => ctx.gwFixtures.get(id));
  if (found.some((fixture) => fixture === undefined)) return 'postponed';
  if (found.some((fixture) => fixture?.finished !== true)) return 'pending';
  return 'final';
}

/**
 * A fixture can join the gameweek after the round was built. The player's
 * gameweek totals are not final until every fixture their team has in it is.
 */
function hasUnfinishedTeamFixture(ctx: SettleContext, teamId: number): boolean {
  return [...ctx.gwFixtures.values()].some(
    (fixture) => !fixture.finished && (fixture.team_h === teamId || fixture.team_a === teamId)
  );
}

/** A goal or an assist, or a clean sheet for a goalkeeper or defender. */
function hasReturned(player: PredictionPlayerRef, element: FplLiveElement): boolean {
  if (element.stats.goals_scored + element.stats.assists > 0) return true;
  const isDefensive = PREDICTION_DEFENSIVE_ELEMENT_TYPES.includes(player.elementType);
  return isDefensive && element.stats.clean_sheets > 0;
}

type Verdict = string[] | 'pending' | 'fixture_postponed' | 'missing_data';

function settlePlayerQuestion(
  ctx: SettleContext,
  question: CaptainOverUnderQuestion | DifferentialQuestion
): Verdict {
  const state = fixtureState(ctx, question.fixtureIds);
  if (state === 'postponed') return 'fixture_postponed';
  if (state === 'pending') return 'pending';
  if (hasUnfinishedTeamFixture(ctx, question.player.teamId)) return 'pending';
  const element = ctx.live.get(question.player.element);
  if (!element) return 'missing_data';
  if (question.template === 'captain_over_under') {
    return [element.stats.total_points > question.line ? 'over' : 'under'];
  }
  return [hasReturned(question.player, element) ? 'yes' : 'no'];
}

/** The highest gameweek score among the offered managers. Level scores are all correct. */
function settleManagerQuestion(ctx: SettleContext, managers: PredictionManagerRef[]): Verdict {
  const rows = managers.map((manager) => ctx.standings.get(manager.entry));
  const scores: { entry: number; points: number }[] = [];
  for (const row of rows) {
    if (!row) return 'missing_data';
    scores.push({ entry: row.entry, points: row.event_total });
  }
  const hasPendingFixture = [...ctx.gwFixtures.values()].some((fixture) => !fixture.finished);
  if (hasPendingFixture) return 'pending';
  const best = Math.max(...scores.map((score) => score.points));
  return scores.filter((score) => score.points === best).map((score) => String(score.entry));
}

function settleCleanSheetQuestion(ctx: SettleContext, question: CleanSheetQuestion): Verdict {
  const state = fixtureState(ctx, [question.fixtureId]);
  if (state === 'postponed') return 'fixture_postponed';
  if (state === 'pending') return 'pending';
  const fixture = ctx.gwFixtures.get(question.fixtureId);
  const conceded = question.isHome ? fixture?.team_a_score : fixture?.team_h_score;
  if (conceded === null || conceded === undefined) return 'missing_data';
  return [conceded === 0 ? 'yes' : 'no'];
}

function settleQuestion(ctx: SettleContext, question: PredictionQuestion): Verdict {
  switch (question.template) {
    case 'captain_over_under':
    case 'differential':
      return settlePlayerQuestion(ctx, question);
    case 'league_top_scorer':
    case 'head_to_head':
      return settleManagerQuestion(ctx, question.managers);
    case 'clean_sheet':
      return settleCleanSheetQuestion(ctx, question);
  }
}

function toOutcome(question: PredictionQuestion, verdict: Verdict): PredictionOutcome {
  const base = { questionId: question.id, template: question.template };
  if (verdict === 'pending') return { ...base, status: 'pending' };
  if (verdict === 'fixture_postponed' || verdict === 'missing_data') {
    return { ...base, status: 'void', reason: verdict };
  }
  return { ...base, status: 'settled', correctOptionIds: verdict };
}

/**
 * Settle a round (RFC 011 sections 4 and 9). Each question gets one outcome:
 *
 * - `settled`, naming the correct option or options;
 * - `void`, when its fixture was postponed out of the gameweek or the data it
 *   needs is gone (a manager who left the league);
 * - `pending`, while a fixture it depends on is not `finished`, because bonus
 *   points are provisional until then.
 *
 * Pure.
 */
export function settleRound(
  round: PredictionRound,
  results: PredictionResults
): PredictionSettlement {
  const { liveGw, standings, fixtures } = results;
  const ctx: SettleContext = {
    gwFixtures: new Map(
      fixtures
        .filter((fixture) => fixture.event === round.gw)
        .map((fixture) => [fixture.id, fixture])
    ),
    live: new Map(liveGw.elements.map((element) => [element.id, element])),
    standings: new Map(standings.map((row) => [row.entry, row])),
  };
  const outcomes = round.questions.map((question) =>
    toOutcome(question, settleQuestion(ctx, question))
  );
  return {
    leagueId: round.leagueId,
    gw: round.gw,
    complete: outcomes.every((outcome) => outcome.status !== 'pending'),
    outcomes,
  };
}

/** One point per correct answer (RFC 011 section 5). Void and pending questions score nothing. */
export function scorePredictionAnswers(
  settlement: PredictionSettlement,
  answers: PredictionAnswers
): number {
  let score = 0;
  for (const outcome of settlement.outcomes) {
    if (outcome.status !== 'settled') continue;
    const answer = answers[outcome.questionId];
    if (answer !== undefined && outcome.correctOptionIds.includes(answer)) score += 1;
  }
  return score;
}

/**
 * The current streak: consecutive gameweeks, counting back from the latest,
 * with three or more correct. `scores` is oldest first.
 */
export function countPredictionStreak(scores: number[]): number {
  let streak = 0;
  for (let index = scores.length - 1; index >= 0; index -= 1) {
    const score = scores[index];
    if (score === undefined || score < PREDICTION_STREAK_MIN_CORRECT) break;
    streak += 1;
  }
  return streak;
}
