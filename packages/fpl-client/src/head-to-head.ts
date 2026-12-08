import type {
  FplBootstrapStatic,
  FplEntryGameweekPicks,
  FplFixture,
  FplLiveGameweek,
  FplPlayer,
} from '@simplyfpl/types';

import { predictBonusPoints } from './bonus-points';
import type { BonusPrediction } from './bonus-points';
import { projectMultipliers } from './head-to-head-projection';
import type { GameweekState } from './head-to-head-projection';

export type HeadToHeadPosition = 'gk' | 'def' | 'mid' | 'fwd';

export type HeadToHeadSide = 'you' | 'them';

export type HeadToHeadSwingEventType = 'goal' | 'assist' | 'clean_sheet';

export type HeadToHeadFixtureStatus = 'upcoming' | 'live';

export interface HeadToHeadSwingEvent {
  type: HeadToHeadSwingEventType;
  /** Signed change to the gap if this happens once: positive helps you, negative helps them. */
  points: number;
  /** True when this one event changes who leads, or breaks a level match-up. */
  decisive: boolean;
}

export interface HeadToHeadSwing {
  elementId: number;
  name: string;
  teamShort: string;
  teamCode: number;
  position: HeadToHeadPosition;
  /** The manager this player's points help. */
  side: HeadToHeadSide;
  /** Your stake after projected autosubs: 0 (not counting), 1, 2 (captain), 3 (triple captain). */
  yourMultiplier: number;
  theirMultiplier: number;
  /** `yourMultiplier - theirMultiplier`. Never 0: players who cancel out are left off the list. */
  netMultiplier: number;
  /** The player's next unfinished fixture this gameweek. */
  fixtureId: number;
  kickoffTime: string | null;
  status: HeadToHeadFixtureStatus;
  events: HeadToHeadSwingEvent[];
}

export interface HeadToHeadRemaining {
  /** Unfinished players whose points help you. */
  you: number;
  /** Unfinished players whose points help them. */
  them: number;
}

export interface HeadToHead {
  /** Your live points minus theirs. Positive means you lead. */
  gap: number;
  swings: HeadToHeadSwing[];
  remaining: HeadToHeadRemaining;
}

export interface ComputeHeadToHeadArgs {
  yourPicks: FplEntryGameweekPicks;
  theirPicks: FplEntryGameweekPicks;
  bootstrap: FplBootstrapStatic;
  liveGw: FplLiveGameweek;
  fixtures: FplFixture[];
  /** Precomputed provisional-bonus map; derived from fixtures + liveGw if omitted. */
  bonusMap?: Map<number, BonusPrediction>;
}

const POSITION_FROM_ELEMENT_TYPE = new Map<number, HeadToHeadPosition>([
  [1, 'gk'],
  [2, 'def'],
  [3, 'mid'],
  [4, 'fwd'],
]);

const GOAL_POINTS: Record<HeadToHeadPosition, number> = { gk: 10, def: 6, mid: 5, fwd: 4 };
const ASSIST_POINTS = 3;
const CLEAN_SHEET_POINTS: Record<HeadToHeadPosition, number> = { gk: 4, def: 4, mid: 1, fwd: 0 };

interface TeamRef {
  shortName: string;
  code: number;
}

const UNKNOWN_TEAM: TeamRef = { shortName: '', code: 0 };

interface HeadToHeadContext extends GameweekState {
  teamsById: Map<number, TeamRef>;
  bonus: Map<number, BonusPrediction>;
}

function isFixtureOver(fixture: FplFixture): boolean {
  return fixture.finished || fixture.finished_provisional === true;
}

function kickoffMs(kickoffTime: string | null): number {
  if (kickoffTime === null) return Number.POSITIVE_INFINITY;
  const parsed = Date.parse(kickoffTime);
  return Number.isNaN(parsed) ? Number.POSITIVE_INFINITY : parsed;
}

function buildNextFixtureByTeam(fixtures: FplFixture[], gameweek: number): Map<number, FplFixture> {
  const unfinished = fixtures
    .filter((f) => f.event === gameweek && !isFixtureOver(f))
    .sort((a, b) => kickoffMs(a.kickoff_time) - kickoffMs(b.kickoff_time) || a.id - b.id);

  const next = new Map<number, FplFixture>();
  for (const fixture of unfinished) {
    for (const teamId of [fixture.team_h, fixture.team_a]) {
      if (!next.has(teamId)) next.set(teamId, fixture);
    }
  }
  return next;
}

function buildContext(args: ComputeHeadToHeadArgs): HeadToHeadContext {
  const { yourPicks, bootstrap, liveGw, fixtures, bonusMap } = args;

  const playersById = new Map<number, FplPlayer>();
  for (const player of bootstrap.elements) playersById.set(player.id, player);

  const teamsById = new Map<number, TeamRef>();
  for (const team of bootstrap.teams) {
    teamsById.set(team.id, { shortName: team.short_name, code: team.code });
  }

  return {
    playersById,
    teamsById,
    liveById: new Map(liveGw.elements.map((e) => [e.id, e])),
    nextFixtureByTeam: buildNextFixtureByTeam(fixtures, yourPicks.entry_history.event),
    bonus: bonusMap ?? predictBonusPoints(liveGw, fixtures, bootstrap),
  };
}

/** Live points incl. provisional bonus, before any multiplier. */
function livePointsFor(elementId: number, ctx: HeadToHeadContext): number {
  const live = ctx.liveById.get(elementId);
  if (!live) return 0;
  const bonusInfo = ctx.bonus.get(elementId);
  const provisionalBonus = bonusInfo?.provisional ? bonusInfo.bonus : 0;
  return live.stats.total_points + provisionalBonus;
}

function squadPoints(
  picks: FplEntryGameweekPicks,
  multipliers: Map<number, number>,
  ctx: HeadToHeadContext
): number {
  let total = 0;
  for (const [elementId, multiplier] of multipliers) {
    total += livePointsFor(elementId, ctx) * multiplier;
  }
  return total - picks.entry_history.event_transfers_cost;
}

/** A clean sheet can still be gained: not already conceded, and not already in his points. */
function isCleanSheetOpen(player: FplPlayer, fixture: FplFixture, ctx: HeadToHeadContext): boolean {
  if (fixture.started !== true) return true;

  const conceded = player.team === fixture.team_h ? fixture.team_a_score : fixture.team_h_score;
  if ((conceded ?? 0) > 0) return false;

  const explain = ctx.liveById.get(player.id)?.explain ?? [];
  const isAlreadyAwarded = explain.some(
    (e) =>
      e.fixture === fixture.id &&
      e.stats.some((s) => s.identifier === 'clean_sheets' && s.points > 0)
  );
  return !isAlreadyAwarded;
}

function changesLeader(gapBefore: number, gapAfter: number): boolean {
  if (gapAfter === 0) return false;
  return Math.sign(gapBefore) !== Math.sign(gapAfter);
}

interface SwingEventInput {
  position: HeadToHeadPosition;
  netMultiplier: number;
  gap: number;
  cleanSheetOpen: boolean;
}

function buildSwingEvents(input: SwingEventInput): HeadToHeadSwingEvent[] {
  const { position, netMultiplier, gap, cleanSheetOpen } = input;

  const values: [HeadToHeadSwingEventType, number][] = [
    ['goal', GOAL_POINTS[position]],
    ['assist', ASSIST_POINTS],
  ];
  if (cleanSheetOpen && CLEAN_SHEET_POINTS[position] > 0) {
    values.push(['clean_sheet', CLEAN_SHEET_POINTS[position]]);
  }

  return values.map(([type, value]) => {
    const points = value * netMultiplier;
    return { type, points, decisive: changesLeader(gap, gap + points) };
  });
}

interface SwingInput {
  elementId: number;
  yourMultiplier: number;
  theirMultiplier: number;
  gap: number;
}

function buildSwing(input: SwingInput, ctx: HeadToHeadContext): HeadToHeadSwing | null {
  const { elementId, yourMultiplier, theirMultiplier, gap } = input;
  const netMultiplier = yourMultiplier - theirMultiplier;
  if (netMultiplier === 0) return null;

  const player = ctx.playersById.get(elementId);
  if (!player) return null;
  const position = POSITION_FROM_ELEMENT_TYPE.get(player.element_type);
  if (!position) return null;
  const fixture = ctx.nextFixtureByTeam.get(player.team);
  if (!fixture) return null;

  const team = ctx.teamsById.get(player.team) ?? UNKNOWN_TEAM;
  return {
    elementId,
    name: player.web_name,
    teamShort: team.shortName,
    teamCode: team.code,
    position,
    side: netMultiplier > 0 ? 'you' : 'them',
    yourMultiplier,
    theirMultiplier,
    netMultiplier,
    fixtureId: fixture.id,
    kickoffTime: fixture.kickoff_time,
    status: fixture.started === true ? 'live' : 'upcoming',
    events: buildSwingEvents({
      position,
      netMultiplier,
      gap,
      cleanSheetOpen: isCleanSheetOpen(player, fixture, ctx),
    }),
  };
}

function compareSwings(a: HeadToHeadSwing, b: HeadToHeadSwing): number {
  return (
    kickoffMs(a.kickoffTime) - kickoffMs(b.kickoffTime) ||
    Math.abs(b.netMultiplier) - Math.abs(a.netMultiplier) ||
    a.elementId - b.elementId
  );
}

/**
 * The live match-up between you and one rival: the points gap, and the events that would
 * move it. Deterministic, no simulation.
 *
 * `gap` is your live points minus theirs. Both totals include provisional bonus, projected
 * autosubs, the vice-captain taking over from a captain who blanked, chips (Triple Captain
 * triples, Bench Boost counts the bench) and transfer hits.
 *
 * `swings` lists only players with a net multiplier difference whose gameweek is not over.
 * A player both managers start cancels out. A player one manager captains and the other
 * only starts has a net multiplier of 1. Each swing carries the gap change for one goal,
 * one assist and a clean sheet, already multiplied by the net multiplier and signed from
 * your point of view. Swings are ordered by kick-off time.
 *
 * Only fixtures of the picks' gameweek are read, so the full season list is safe to pass.
 */
export function computeHeadToHead(args: ComputeHeadToHeadArgs): HeadToHead {
  const { yourPicks, theirPicks } = args;
  const ctx = buildContext(args);

  const yours = projectMultipliers(yourPicks, args.bootstrap, ctx);
  const theirs = projectMultipliers(theirPicks, args.bootstrap, ctx);

  const gap = squadPoints(yourPicks, yours, ctx) - squadPoints(theirPicks, theirs, ctx);

  const swings: HeadToHeadSwing[] = [];
  for (const elementId of new Set([...yours.keys(), ...theirs.keys()])) {
    const swing = buildSwing(
      {
        elementId,
        yourMultiplier: yours.get(elementId) ?? 0,
        theirMultiplier: theirs.get(elementId) ?? 0,
        gap,
      },
      ctx
    );
    if (swing) swings.push(swing);
  }
  swings.sort(compareSwings);

  return {
    gap,
    swings,
    remaining: {
      you: swings.filter((s) => s.side === 'you').length,
      them: swings.filter((s) => s.side === 'them').length,
    },
  };
}
