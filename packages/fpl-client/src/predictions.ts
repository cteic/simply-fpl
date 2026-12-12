import type {
  CaptainOverUnderQuestion,
  CleanSheetQuestion,
  DifferentialQuestion,
  FplBootstrapStatic,
  FplEntryGameweekPicks,
  FplFixture,
  FplLeague,
  FplLeagueStanding,
  FplPlayer,
  HeadToHeadQuestion,
  LeagueTopScorerQuestion,
  PredictionManagerRef,
  PredictionPlayerRef,
  PredictionQuestion,
  PredictionRound,
  PredictionTemplate,
} from '@simplyfpl/types';

/** The over/under line for the captain question. A half point, so it never ties. */
export const PREDICTION_CAPTAIN_LINE = 7.5;
/** How many managers the top-scorer question offers. */
export const PREDICTION_TOP_SCORER_OPTIONS = 4;

/** 1=GKP and 2=DEF: the positions a clean sheet counts as a return for. */
export const PREDICTION_DEFENSIVE_ELEMENT_TYPES: readonly number[] = [1, 2];

/** What `buildPredictionRound` reads. `league` is the table as it stood at the deadline. */
export interface PredictionRoundInput {
  league: FplLeague;
  picksByEntry: Readonly<Record<number, FplEntryGameweekPicks>>;
  bootstrap: FplBootstrapStatic;
  fixtures: FplFixture[];
}

interface LeagueTally {
  leagueSize: number;
  captainedBy: Map<number, number>;
  ownedBy: Map<number, number>;
}

function bump(counts: Map<number, number>, key: number): void {
  counts.set(key, (counts.get(key) ?? 0) + 1);
}

function compareKickoff(a: FplFixture, b: FplFixture): number {
  const byKickoff = (a.kickoff_time ?? '').localeCompare(b.kickoff_time ?? '');
  return byKickoff === 0 ? a.id - b.id : byKickoff;
}

/** Picks in entry-id order, so the round never depends on the order the caller built the record in. */
function orderedPicks(
  picksByEntry: Readonly<Record<number, FplEntryGameweekPicks>>
): FplEntryGameweekPicks[] {
  return Object.keys(picksByEntry)
    .map(Number)
    .sort((a, b) => a - b)
    .flatMap((entry) => {
      const picks = picksByEntry[entry];
      return picks ? [picks] : [];
    });
}

function resolveGameweek(
  picks: FplEntryGameweekPicks[],
  bootstrap: FplBootstrapStatic
): number | undefined {
  const fromPicks = picks[0]?.entry_history.event;
  if (fromPicks !== undefined) return fromPicks;
  return bootstrap.events.find((event) => event.is_current)?.id;
}

function tallyLeague(picks: FplEntryGameweekPicks[]): LeagueTally {
  const captainedBy = new Map<number, number>();
  const ownedBy = new Map<number, number>();
  for (const squad of picks) {
    for (const pick of squad.picks) {
      bump(ownedBy, pick.element);
      if (pick.is_captain) bump(captainedBy, pick.element);
    }
  }
  return { leagueSize: picks.length, captainedBy, ownedBy };
}

function fixturesByTeam(gwFixtures: FplFixture[]): Map<number, FplFixture[]> {
  const byTeam = new Map<number, FplFixture[]>();
  for (const fixture of gwFixtures) {
    for (const team of [fixture.team_h, fixture.team_a]) {
      byTeam.set(team, [...(byTeam.get(team) ?? []), fixture]);
    }
  }
  return byTeam;
}

function playerRef(player: FplPlayer): PredictionPlayerRef {
  return {
    element: player.id,
    webName: player.web_name,
    teamId: player.team,
    elementType: player.element_type,
  };
}

function managerRef(row: FplLeagueStanding): PredictionManagerRef {
  return { entry: row.entry, playerName: row.player_name, entryName: row.entry_name };
}

function isAvailable(player: FplPlayer): boolean {
  return player.status === undefined || player.status === 'a' || player.status === 'd';
}

interface BuildContext {
  idFor: (template: PredictionTemplate) => string;
  tally: LeagueTally;
  players: Map<number, FplPlayer>;
  teamFixtures: Map<number, FplFixture[]>;
  bootstrap: FplBootstrapStatic;
  table: FplLeagueStanding[];
}

/** The league's most-captained player who has a fixture. Ties go to the lower element id. */
function buildCaptainQuestion(ctx: BuildContext): CaptainOverUnderQuestion | undefined {
  const [top] = [...ctx.tally.captainedBy.entries()]
    .filter(([element]) => {
      const player = ctx.players.get(element);
      return player !== undefined && ctx.teamFixtures.has(player.team);
    })
    .sort(([elementA, countA], [elementB, countB]) => countB - countA || elementA - elementB);
  if (!top) return undefined;
  const [element, captainedBy] = top;
  const player = ctx.players.get(element);
  if (!player) return undefined;
  return {
    id: ctx.idFor('captain_over_under'),
    template: 'captain_over_under',
    optionIds: ['over', 'under'],
    player: playerRef(player),
    line: PREDICTION_CAPTAIN_LINE,
    captainedBy,
    leagueSize: ctx.tally.leagueSize,
    fixtureIds: (ctx.teamFixtures.get(player.team) ?? []).map((fixture) => fixture.id),
  };
}

/** The top of the league table, up to four managers. */
function buildTopScorerQuestion(ctx: BuildContext): LeagueTopScorerQuestion | undefined {
  const managers = ctx.table.slice(0, PREDICTION_TOP_SCORER_OPTIONS).map(managerRef);
  if (managers.length < 2) return undefined;
  return {
    id: ctx.idFor('league_top_scorer'),
    template: 'league_top_scorer',
    optionIds: managers.map((manager) => String(manager.entry)),
    managers,
  };
}

/** The two neighbours in the table with the smallest points gap. Ties go to the higher pair. */
function buildHeadToHeadQuestion(ctx: BuildContext): HeadToHeadQuestion | undefined {
  let closest: { upper: FplLeagueStanding; lower: FplLeagueStanding; gap: number } | undefined;
  for (let index = 0; index + 1 < ctx.table.length; index += 1) {
    const upper = ctx.table[index];
    const lower = ctx.table[index + 1];
    if (!upper || !lower) continue;
    const gap = Math.abs(upper.total - lower.total);
    if (!closest || gap < closest.gap) closest = { upper, lower, gap };
  }
  if (!closest) return undefined;
  return {
    id: ctx.idFor('head_to_head'),
    template: 'head_to_head',
    optionIds: [String(closest.upper.entry), String(closest.lower.entry)],
    managers: [managerRef(closest.upper), managerRef(closest.lower)],
  };
}

/**
 * The player fewest managers here own, who is fit and has a fixture. Ties go to
 * the higher season points total, then the lower element id.
 */
function buildDifferentialQuestion(
  ctx: BuildContext,
  excludeElement: number | undefined
): DifferentialQuestion | undefined {
  const { leagueSize } = ctx.tally;
  const candidates: { player: FplPlayer; ownedBy: number }[] = [];
  for (const [element, ownedBy] of ctx.tally.ownedBy) {
    const player = ctx.players.get(element);
    if (!player || element === excludeElement) continue;
    if (ownedBy >= leagueSize || !isAvailable(player)) continue;
    if (!ctx.teamFixtures.has(player.team)) continue;
    candidates.push({ player, ownedBy });
  }
  candidates.sort(
    (a, b) =>
      a.ownedBy - b.ownedBy ||
      b.player.total_points - a.player.total_points ||
      a.player.id - b.player.id
  );
  const [pick] = candidates;
  if (!pick) return undefined;
  return {
    id: ctx.idFor('differential'),
    template: 'differential',
    optionIds: ['yes', 'no'],
    player: playerRef(pick.player),
    ownedBy: pick.ownedBy,
    leagueSize,
    fixtureIds: (ctx.teamFixtures.get(pick.player.team) ?? []).map((fixture) => fixture.id),
  };
}

/**
 * The club whose goalkeepers and defenders this league owns most, in its first
 * fixture of the gameweek. Ties go to the lower team id.
 */
function countDefendersByTeam(ctx: BuildContext): Map<number, number> {
  const defendersByTeam = new Map<number, number>();
  for (const [element, ownedBy] of ctx.tally.ownedBy) {
    const player = ctx.players.get(element);
    if (!player || !PREDICTION_DEFENSIVE_ELEMENT_TYPES.includes(player.element_type)) continue;
    if (!ctx.teamFixtures.has(player.team)) continue;
    defendersByTeam.set(player.team, (defendersByTeam.get(player.team) ?? 0) + ownedBy);
  }
  return defendersByTeam;
}

function buildCleanSheetQuestion(ctx: BuildContext): CleanSheetQuestion | undefined {
  const [top] = [...countDefendersByTeam(ctx).entries()].sort(
    ([teamA, countA], [teamB, countB]) => countB - countA || teamA - teamB
  );
  if (!top) return undefined;
  const [teamId, ownedDefenders] = top;
  const fixture = ctx.teamFixtures.get(teamId)?.[0];
  const team = ctx.bootstrap.teams.find((candidate) => candidate.id === teamId);
  if (!fixture || !team) return undefined;
  const isHome = fixture.team_h === teamId;
  return {
    id: ctx.idFor('clean_sheet'),
    template: 'clean_sheet',
    optionIds: ['yes', 'no'],
    teamId,
    teamName: team.name,
    opponentTeamId: isHome ? fixture.team_a : fixture.team_h,
    isHome,
    fixtureId: fixture.id,
    ownedDefenders,
  };
}

/**
 * Build one league's round for a gameweek (RFC 011 section 4): up to five
 * questions from fixed templates, using the league's own captaincy, ownership
 * and standings.
 *
 * Pure and deterministic: the same league, picks, bootstrap and fixtures give
 * the same round, whatever order the inputs arrive in. The gameweek comes from
 * the picks, or from the bootstrap's current event when there are none. A
 * template the data cannot fill (a one-manager league has no head to head) is
 * left out.
 */
export function buildPredictionRound(input: PredictionRoundInput): PredictionRound {
  const { league, picksByEntry, bootstrap, fixtures } = input;
  const leagueId = league.league.id;
  const allPicks = orderedPicks(picksByEntry);
  const gw = resolveGameweek(allPicks, bootstrap);
  if (gw === undefined) {
    throw new Error(`Cannot build a prediction round for league ${leagueId}: no gameweek`);
  }
  const picks = allPicks.filter((squad) => squad.entry_history.event === gw);
  const gwFixtures = fixtures.filter((fixture) => fixture.event === gw).sort(compareKickoff);

  const ctx: BuildContext = {
    idFor: (template) => `${leagueId}:${gw}:${template}`,
    tally: tallyLeague(picks),
    players: new Map(bootstrap.elements.map((player) => [player.id, player])),
    teamFixtures: fixturesByTeam(gwFixtures),
    bootstrap,
    table: [...league.standings.results].sort(
      (a, b) => a.rank_sort - b.rank_sort || a.entry - b.entry
    ),
  };

  const captain = buildCaptainQuestion(ctx);
  const candidates: (PredictionQuestion | undefined)[] = [
    captain,
    buildTopScorerQuestion(ctx),
    buildHeadToHeadQuestion(ctx),
    buildDifferentialQuestion(ctx, captain?.player.element),
    buildCleanSheetQuestion(ctx),
  ];

  return {
    leagueId,
    gw,
    locksAt: bootstrap.events.find((event) => event.id === gw)?.deadline_time ?? null,
    questions: candidates.flatMap((question) => (question ? [question] : [])),
  };
}
