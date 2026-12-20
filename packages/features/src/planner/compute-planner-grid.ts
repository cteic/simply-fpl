import type {
  FplBootstrapStatic,
  FplDifficulty,
  FplEntryGameweekPicks,
  FplFixture,
  FplPlayer,
  FplTeam,
} from '@simplyfpl/types';

export type PlannerForm = 'good' | 'avg' | 'warning' | 'bad' | 'none';

export interface PlannerPlayerCell {
  playerId: number;
  name: string;
  teamId: number;
  fdr: FplDifficulty;
  isHome: boolean;
  opponent: string;
  doubleGameweek: boolean;
  blank: boolean;
  form: PlannerForm;
}

export interface PlannerGridCell {
  gameweek: number;
  label: string;
  players: PlannerPlayerCell[];
}

/** An FPL season has 38 gameweeks. There is never a GW39. */
export const SEASON_LAST_GAMEWEEK = 38;

export interface PlannerGameweekSpan {
  first: number;
  last: number;
  count: number;
}

/**
 * The gameweeks the planner shows: `count` from `startGameweek`, cut off at
 * the end of the season so the last weeks never show GW39 and beyond.
 */
export function plannerGameweekSpan(startGameweek: number, count: number): PlannerGameweekSpan {
  const last = Math.min(startGameweek + count - 1, SEASON_LAST_GAMEWEEK);
  return { first: startGameweek, last, count: Math.max(0, last - startGameweek + 1) };
}

interface ComputeArgs {
  picks: FplEntryGameweekPicks;
  bootstrap: FplBootstrapStatic;
  fixtures: FplFixture[];
  startGameweek: number;
  count?: number;
}

interface GridLookups {
  playersById: Map<number, FplPlayer>;
  teamsById: Map<number, FplTeam>;
  fixturesByGwTeam: Map<number, Map<number, FplFixture[]>>;
}

function indexFixtures(fixtures: FplFixture[]): Map<number, Map<number, FplFixture[]>> {
  const fixturesByGwTeam = new Map<number, Map<number, FplFixture[]>>();
  for (const fixture of fixtures) {
    if (fixture.event === null) continue;
    const gwMap = fixturesByGwTeam.get(fixture.event) ?? new Map<number, FplFixture[]>();
    pushTo(gwMap, fixture.team_h, fixture);
    pushTo(gwMap, fixture.team_a, fixture);
    fixturesByGwTeam.set(fixture.event, gwMap);
  }
  return fixturesByGwTeam;
}

function gameweekLabel(bootstrap: FplBootstrapStatic, gw: number): string {
  const event = bootstrap.events.find((e) => e.id === gw);
  const isCurrent = event?.is_current ?? false;
  const baseLabel = `GW${gw}`;
  return isCurrent ? `${baseLabel} · Live` : baseLabel;
}

function buildPlayerCells(
  starters: FplEntryGameweekPicks['picks'],
  gw: number,
  lookups: GridLookups
): PlannerPlayerCell[] {
  const teamMap = lookups.fixturesByGwTeam.get(gw);
  const playerCells: PlannerPlayerCell[] = [];
  for (const pick of starters) {
    const player = lookups.playersById.get(pick.element);
    if (!player) continue;
    const teamFixtures = teamMap?.get(player.team) ?? [];
    const cell = buildPlayerCell(player, teamFixtures, lookups.teamsById);
    playerCells.push(cell);
  }
  return playerCells;
}

export function computePlannerGrid({
  picks,
  bootstrap,
  fixtures,
  startGameweek,
  count = 5,
}: ComputeArgs): PlannerGridCell[] {
  const playersById = new Map<number, FplPlayer>();
  for (const player of bootstrap.elements) playersById.set(player.id, player);

  const teamsById = new Map<number, FplTeam>();
  for (const team of bootstrap.teams) teamsById.set(team.id, team);

  const lookups: GridLookups = {
    playersById,
    teamsById,
    fixturesByGwTeam: indexFixtures(fixtures),
  };

  const starters = picks.picks
    .filter((pick) => pick.position <= 11)
    .sort((a, b) => a.position - b.position);

  const cells: PlannerGridCell[] = [];
  const span = plannerGameweekSpan(startGameweek, count);
  for (let i = 0; i < span.count; i += 1) {
    const gw = startGameweek + i;
    const label = gameweekLabel(bootstrap, gw);
    const playerCells = buildPlayerCells(starters, gw, lookups);
    cells.push({ gameweek: gw, label: dgwLabel(label, playerCells), players: playerCells });
  }

  return cells;
}

function pushTo(map: Map<number, FplFixture[]>, key: number, value: FplFixture) {
  const existing = map.get(key);
  if (existing) {
    existing.push(value);
  } else {
    map.set(key, [value]);
  }
}

function summariseFixtures(
  teamId: number,
  teamFixtures: FplFixture[],
  teamsById: Map<number, FplTeam>
) {
  let worstFdr: FplDifficulty = 3;
  const opponentParts: string[] = [];
  let isHome = false;
  let isAssigned = false;

  for (const fixture of teamFixtures) {
    const isPlayingHome = fixture.team_h === teamId;
    const fdr = isPlayingHome ? fixture.team_h_difficulty : fixture.team_a_difficulty;
    if (!isAssigned || fdr > worstFdr) {
      worstFdr = fdr;
      isHome = isPlayingHome;
      isAssigned = true;
    }
    const opponentId = isPlayingHome ? fixture.team_a : fixture.team_h;
    const opponentShort = teamsById.get(opponentId)?.short_name ?? '—';
    opponentParts.push(`${opponentShort} (${isPlayingHome ? 'H' : 'A'})`);
  }

  return { worstFdr, isHome, opponentParts };
}

function buildPlayerCell(
  player: FplPlayer,
  teamFixtures: FplFixture[],
  teamsById: Map<number, FplTeam>
): PlannerPlayerCell {
  const isBlank = teamFixtures.length === 0;
  const isDoubleGameweek = teamFixtures.length > 1;

  const { worstFdr, isHome, opponentParts } = summariseFixtures(
    player.team,
    teamFixtures,
    teamsById
  );

  return {
    playerId: player.id,
    name: player.web_name,
    teamId: player.team,
    fdr: isBlank ? 3 : worstFdr,
    isHome,
    opponent: isBlank ? 'Blank' : opponentParts.join(' · '),
    doubleGameweek: isDoubleGameweek,
    blank: isBlank,
    form: deriveForm(player),
  };
}

/**
 * The dot means one thing: availability. It used to mix last gameweek's points
 * with injury status, so an amber dot could be a 2-point return or a 25% doubt
 * and the reader could not tell which.
 */
function deriveForm(player: FplPlayer): PlannerForm {
  const chance = player.chance_of_playing_next_round;
  if (chance === null || chance >= 100) return 'none';
  return chance === 0 ? 'bad' : 'warning';
}

function dgwLabel(base: string, players: PlannerPlayerCell[]): string {
  const hasDgw = players.some((p) => p.doubleGameweek);
  const hasBlank = players.some((p) => p.blank);
  if (hasDgw && hasBlank) return `${base} · DGW/Blanks`;
  if (hasDgw) return `${base} · DGW`;
  if (hasBlank) return `${base} · Blanks`;
  return base;
}
