import type {
  FplBootstrapStatic,
  FplEntryGameweekPicks,
  FplEntryPick,
  FplFixture,
  FplLiveElement,
  FplLiveGameweek,
  FplPlayer,
} from '@simplyfpl/types';

import { applyAutosubs } from './autosubs';

const BENCH_BOOST = 'bboost';
const LAST_STARTER_POSITION = 11;
// Stand-in minutes for a player who can still take the field, so the autosub pass keeps him.
const MAY_STILL_PLAY_MINUTES = 1;

/** What the gameweek looks like right now, indexed for lookups by player. */
export interface GameweekState {
  playersById: Map<number, FplPlayer>;
  liveById: Map<number, FplLiveElement>;
  /** Team id -> that team's next unfinished fixture this gameweek. Absent once the team is done. */
  nextFixtureByTeam: Map<number, FplFixture>;
  /** Teams with a fixture this gameweek that has not kicked off yet. */
  teamsYetToKickOff: Set<number>;
}

function isFixtureOver(fixture: FplFixture): boolean {
  return fixture.finished || fixture.finished_provisional === true;
}

function hasKickedOff(fixture: FplFixture): boolean {
  return fixture.started === true || isFixtureOver(fixture);
}

export function kickoffMs(kickoffTime: string | null): number {
  if (kickoffTime === null) return Number.POSITIVE_INFINITY;
  const parsed = Date.parse(kickoffTime);
  return Number.isNaN(parsed) ? Number.POSITIVE_INFINITY : parsed;
}

/** Team id -> that team's next unfinished fixture in `gameweek`. */
export function buildNextFixtureByTeam(
  fixtures: FplFixture[],
  gameweek: number
): Map<number, FplFixture> {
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

/** Teams with a fixture in `gameweek` that has not kicked off yet. */
export function buildTeamsYetToKickOff(fixtures: FplFixture[], gameweek: number): Set<number> {
  const teams = new Set<number>();
  for (const fixture of fixtures) {
    if (fixture.event !== gameweek || hasKickedOff(fixture)) continue;
    teams.add(fixture.team_h);
    teams.add(fixture.team_a);
  }
  return teams;
}

export interface GameweekStateInput {
  bootstrap: FplBootstrapStatic;
  liveGw: FplLiveGameweek;
  fixtures: FplFixture[];
  gameweek: number;
}

/**
 * The one place the gameweek state is built, so the post-subs view and the
 * head-to-head projection read fixtures the same way.
 */
export function buildGameweekState(input: GameweekStateInput): GameweekState {
  const { bootstrap, liveGw, fixtures, gameweek } = input;
  return {
    playersById: new Map(bootstrap.elements.map((p) => [p.id, p])),
    liveById: new Map(liveGw.elements.map((e) => [e.id, e])),
    nextFixtureByTeam: buildNextFixtureByTeam(fixtures, gameweek),
    teamsYetToKickOff: buildTeamsYetToKickOff(fixtures, gameweek),
  };
}

function minutesFor(elementId: number, state: GameweekState): number {
  return state.liveById.get(elementId)?.stats.minutes ?? 0;
}

function hasMatchToKickOff(elementId: number, state: GameweekState): boolean {
  const player = state.playersById.get(elementId);
  return player !== undefined && state.teamsYetToKickOff.has(player.team);
}

/**
 * He has no minutes and no match left to kick off. His match may still be in
 * progress: during a match a starter on 0 minutes is substituted.
 */
function hasBlanked(elementId: number, state: GameweekState): boolean {
  return !hasMatchToKickOff(elementId, state) && minutesFor(elementId, state) === 0;
}

/** He has no minutes yet, but a match of his has not kicked off. */
function mayStillPlay(elementId: number, state: GameweekState): boolean {
  return hasMatchToKickOff(elementId, state) && minutesFor(elementId, state) === 0;
}

function emptyLiveElement(id: number): FplLiveElement {
  return {
    id,
    stats: {
      minutes: 0,
      goals_scored: 0,
      assists: 0,
      clean_sheets: 0,
      goals_conceded: 0,
      yellow_cards: 0,
      red_cards: 0,
      saves: 0,
      bonus: 0,
      bps: 0,
      total_points: 0,
      clearances_blocks_interceptions: 0,
      tackles: 0,
    },
    explain: [],
  };
}

/**
 * Live data as the autosub pass should see it mid-gameweek. `applyAutosubs` reads 0 minutes
 * as "did not play". A player whose match has not kicked off is given stand-in minutes, so
 * that starter keeps his place and that bench player is the projected replacement for a
 * starter who blanked. Once his match kicks off, 0 minutes counts as not playing.
 */
function projectLiveForAutosubs(
  squadElementIds: Set<number>,
  state: GameweekState
): FplLiveGameweek {
  const elements: FplLiveElement[] = [];
  for (const elementId of squadElementIds) {
    const live = state.liveById.get(elementId) ?? emptyLiveElement(elementId);
    if (mayStillPlay(elementId, state)) {
      elements.push({ ...live, stats: { ...live.stats, minutes: MAY_STILL_PLAY_MINUTES } });
    } else {
      elements.push(live);
    }
  }
  return { elements };
}

/**
 * Official rule: a captain who plays no minutes hands the armband multiplier to the
 * vice-captain. If the vice-captain also blanks, nobody gets it. This runs first, on the
 * fixture state, so a captain who may still play keeps the armband; `applyAutosubs` then
 * substitutes the blank captain like any starter.
 */
function promoteViceCaptain(
  picks: FplEntryGameweekPicks,
  state: GameweekState
): FplEntryGameweekPicks {
  const captain = picks.picks.find((p) => p.is_captain);
  if (!captain || captain.multiplier <= 1 || !hasBlanked(captain.element, state)) return picks;

  const vice = picks.picks.find((p) => p.is_vice_captain);
  const armbandTaker =
    vice?.multiplier === 1 && !hasBlanked(vice.element, state) ? vice.element : null;

  const promoted = picks.picks.map((p): FplEntryPick => {
    if (p.element === captain.element) return { ...p, multiplier: 1 };
    if (p.element === armbandTaker) {
      return { ...p, multiplier: captain.multiplier };
    }
    return p;
  });
  return { ...picks, picks: promoted };
}

/**
 * The picks once the armband rule and automatic substitutions are projected
 * from where the gameweek stands. A player on 0 minutes with no match left to
 * kick off is treated as not playing, even while his match is in progress. A
 * starter whose match has not kicked off keeps his place, and a bench player
 * whose match has not kicked off is a valid replacement.
 */
export function projectAutosubPicks(
  picks: FplEntryGameweekPicks,
  bootstrap: FplBootstrapStatic,
  state: GameweekState
): FplEntryGameweekPicks {
  const squadIds = new Set(picks.picks.map((p) => p.element));
  return applyAutosubs(
    promoteViceCaptain(picks, state),
    projectLiveForAutosubs(squadIds, state),
    bootstrap
  );
}

export interface PostSubsPicksInput {
  picks: FplEntryGameweekPicks;
  liveGw: FplLiveGameweek;
  bootstrap: FplBootstrapStatic;
  fixtures: FplFixture[];
}

/**
 * Post-subs picks for a live gameweek. With no fixtures to read, every
 * player with no minutes counts as not playing, as `applyAutosubs` assumes.
 */
export function projectPostSubsPicks(input: PostSubsPicksInput): FplEntryGameweekPicks {
  const { picks, liveGw, bootstrap, fixtures } = input;
  const state = buildGameweekState({
    bootstrap,
    liveGw,
    fixtures,
    gameweek: picks.entry_history.event,
  });
  return projectAutosubPicks(picks, bootstrap, state);
}

/** Element id -> the multiplier his points count at, after projected armband and autosubs. */
export function projectMultipliers(
  picks: FplEntryGameweekPicks,
  bootstrap: FplBootstrapStatic,
  state: GameweekState
): Map<number, number> {
  const projected = projectAutosubPicks(picks, bootstrap, state);

  const isBenchBoost = picks.active_chip === BENCH_BOOST;
  const multipliers = new Map<number, number>();
  for (const pick of projected.picks) {
    if (pick.position <= LAST_STARTER_POSITION) {
      multipliers.set(pick.element, pick.multiplier);
    } else if (isBenchBoost) {
      multipliers.set(pick.element, Math.max(pick.multiplier, 1));
    } else {
      multipliers.set(pick.element, 0);
    }
  }
  return multipliers;
}
