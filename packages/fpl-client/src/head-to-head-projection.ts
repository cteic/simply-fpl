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
}

function isFixtureOver(fixture: FplFixture): boolean {
  return fixture.finished || fixture.finished_provisional === true;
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

function nextFixtureFor(elementId: number, state: GameweekState): FplFixture | null {
  const player = state.playersById.get(elementId);
  if (!player) return null;
  return state.nextFixtureByTeam.get(player.team) ?? null;
}

function minutesFor(elementId: number, state: GameweekState): number {
  return state.liveById.get(elementId)?.stats.minutes ?? 0;
}

/** Every fixture of his is over and he never took the field. */
function hasBlanked(elementId: number, state: GameweekState): boolean {
  return nextFixtureFor(elementId, state) === null && minutesFor(elementId, state) === 0;
}

function mayStillPlay(elementId: number, state: GameweekState): boolean {
  return nextFixtureFor(elementId, state) !== null && minutesFor(elementId, state) === 0;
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
 * as "did not play", which is only true once a player's fixtures are over. A player who can
 * still take the field is given stand-in minutes, so an unfinished starter keeps his place
 * and an unfinished bench player is the projected replacement for a starter who blanked.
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
 * from where the gameweek stands. Only a player whose fixtures are all over
 * with no minutes is treated as not playing. A starter whose match has not
 * kicked off keeps his place, and a bench player who may still play is a
 * valid replacement.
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
  const state: GameweekState = {
    playersById: new Map(bootstrap.elements.map((p) => [p.id, p])),
    liveById: new Map(liveGw.elements.map((e) => [e.id, e])),
    nextFixtureByTeam: buildNextFixtureByTeam(fixtures, picks.entry_history.event),
  };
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
