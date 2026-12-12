import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';

import type {
  FplBootstrapStatic,
  FplEntryGameweekPicks,
  FplEntryPick,
  FplFixture,
  FplPlayer,
  RivalSeasonData,
} from '@simplyfpl/types';

import { isFplEntryHistory } from '../entry-guards';

const SEASON = '2025-26';
const LEAGUE_ID = 99000001;
const LAST_GAMEWEEK = 38;
const OVERALL_COHORT_MARKER = '"cohort":"overall"';

export interface RivalArchive {
  managers: RivalSeasonData[];
  /** Element id to club id, from the end-of-season bootstrap. */
  teamByElement: Map<number, number>;
  /** FPL's published most-captained element for each gameweek. */
  mostCaptainedByEvent: Map<number, number>;
  /** Percent of a random sample of the overall field holding each element, per gameweek. */
  ownershipByEvent: Map<number, Map<number, number>>;
  /** Points each element scored, per gameweek. */
  pointsByEvent: Map<number, Map<number, number>>;
  /** Clubs with at least one fixture, per gameweek. */
  teamsPlayingByEvent: Map<number, Set<number>>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function parsePick(raw: unknown): FplEntryPick | undefined {
  if (!isRecord(raw)) return undefined;
  const { element, position, multiplier, is_captain: isCaptain, is_vice_captain: isVice } = raw;
  if (typeof element !== 'number' || typeof position !== 'number') return undefined;
  return {
    element,
    position,
    multiplier: typeof multiplier === 'number' ? multiplier : 1,
    is_captain: isCaptain === true,
    is_vice_captain: isVice === true,
  };
}

function parsePicks(raw: unknown, event: number): FplEntryGameweekPicks | undefined {
  if (!isRecord(raw) || !Array.isArray(raw['picks'])) return undefined;
  const picks = raw['picks'].map(parsePick).filter((pick) => pick !== undefined);
  if (picks.length === 0) return undefined;
  const chip = raw['active_chip'];
  return {
    active_chip: typeof chip === 'string' ? chip : null,
    automatic_subs: [],
    entry_history: {
      event,
      points: 0,
      total_points: 0,
      rank: 0,
      rank_sort: 0,
      overall_rank: 0,
      event_transfers: 0,
      event_transfers_cost: 0,
      points_on_bench: 0,
    },
    picks,
  };
}

function loadManagers(leagueRoot: string): RivalSeasonData[] {
  const entryRoot = join(leagueRoot, 'entry');
  const managers: RivalSeasonData[] = [];
  for (const dirent of readdirSync(entryRoot, { withFileTypes: true })) {
    const entryId = Number(dirent.name);
    if (!dirent.isDirectory() || !Number.isFinite(entryId)) continue;
    const history = readJson(join(entryRoot, dirent.name, 'history.json'));
    if (!isFplEntryHistory(history)) continue;

    const picksByEvent: Record<number, FplEntryGameweekPicks> = {};
    for (let event = 1; event <= LAST_GAMEWEEK; event += 1) {
      const path = join(entryRoot, dirent.name, 'picks', `gw${event}.json`);
      if (!existsSync(path)) continue;
      const picks = parsePicks(readJson(path), event);
      if (picks) picksByEvent[event] = picks;
    }
    // The archive holds no transfers endpoint capture, so timing stays unknown.
    managers.push({ entryId, history, transfers: [], picksByEvent });
  }
  return managers.sort((a, b) => a.entryId - b.entryId);
}

function loadOwnership(cohortRoot: string, event: number): Map<number, number> {
  const counts = new Map<number, number>();
  let managers = 0;
  const lines = readFileSync(join(cohortRoot, `gw${event}`, 'picks.jsonl'), 'utf8').split('\n');
  for (const line of lines) {
    if (!line.includes(OVERALL_COHORT_MARKER)) continue;
    const row: unknown = JSON.parse(line);
    if (!isRecord(row)) continue;
    const squad = parsePicks(row['picks'], event);
    if (!squad) continue;
    managers += 1;
    for (const pick of squad.picks) {
      counts.set(pick.element, (counts.get(pick.element) ?? 0) + 1);
    }
  }
  if (managers === 0) throw new Error(`no overall-cohort picks archived for gameweek ${event}`);
  return new Map([...counts].map(([element, count]) => [element, (count / managers) * 100]));
}

function loadPoints(seasonRoot: string, event: number): Map<number, number> {
  const raw: unknown = JSON.parse(
    gunzipSync(readFileSync(join(seasonRoot, `gw${event}`, 'live.json.gz'))).toString('utf8')
  );
  const points = new Map<number, number>();
  if (!isRecord(raw) || !Array.isArray(raw['elements'])) return points;
  for (const element of raw['elements']) {
    if (!isRecord(element) || typeof element['id'] !== 'number') continue;
    const stats = element['stats'];
    if (isRecord(stats) && typeof stats['total_points'] === 'number') {
      points.set(element['id'], stats['total_points']);
    }
  }
  return points;
}

function loadTeamsPlaying(seasonRoot: string, event: number): Set<number> {
  const raw = readJson(join(seasonRoot, `gw${event}`, 'fixtures.json'));
  const teams = new Set<number>();
  if (!Array.isArray(raw)) return teams;
  for (const fixture of raw) {
    if (!isRecord(fixture)) continue;
    if (typeof fixture['team_h'] === 'number') teams.add(fixture['team_h']);
    if (typeof fixture['team_a'] === 'number') teams.add(fixture['team_a']);
  }
  return teams;
}

/** Map each row's numeric `id` to its numeric `field`, skipping rows without both. */
function numberPairs(rows: unknown, field: string): Map<number, number> {
  const pairs = new Map<number, number>();
  if (!Array.isArray(rows)) return pairs;
  for (const row of rows) {
    if (!isRecord(row)) continue;
    const id = row['id'];
    const value = row[field];
    if (typeof id === 'number' && typeof value === 'number') pairs.set(id, value);
  }
  return pairs;
}

/**
 * Load the committed 2025-26 league archive plus the per-gameweek field data
 * the captain backtest needs. Disk only, no network.
 */
export function loadRivalArchive(repoRoot: string): RivalArchive {
  const seasonRoot = join(repoRoot, 'var', 'season-archive', SEASON);
  const cohortRoot = join(repoRoot, 'var', 'cohorts');

  const bootstrap = readJson(join(seasonRoot, 'bootstrap-static.json'));
  if (!isRecord(bootstrap)) throw new Error('bootstrap-static.json is not an object');
  const teamByElement = numberPairs(bootstrap['elements'], 'team');
  if (teamByElement.size === 0) throw new Error('bootstrap-static.json has no elements');
  const mostCaptainedByEvent = numberPairs(bootstrap['events'], 'most_captained');

  const ownershipByEvent = new Map<number, Map<number, number>>();
  const pointsByEvent = new Map<number, Map<number, number>>();
  const teamsPlayingByEvent = new Map<number, Set<number>>();
  for (let event = 1; event <= LAST_GAMEWEEK; event += 1) {
    ownershipByEvent.set(event, loadOwnership(cohortRoot, event));
    pointsByEvent.set(event, loadPoints(seasonRoot, event));
    teamsPlayingByEvent.set(event, loadTeamsPlaying(seasonRoot, event));
  }

  return {
    managers: loadManagers(join(seasonRoot, `league-${LEAGUE_ID}`)),
    teamByElement,
    mostCaptainedByEvent,
    ownershipByEvent,
    pointsByEvent,
    teamsPlayingByEvent,
  };
}

interface PlayerSeed {
  id: number;
  team: number;
  ownership: number;
  expected: number;
}

function makePlayer({ id, team, ownership, expected }: PlayerSeed): FplPlayer {
  return {
    id,
    web_name: String(id),
    first_name: '',
    second_name: '',
    team,
    element_type: 0,
    now_cost: 0,
    total_points: 0,
    event_points: 0,
    selected_by_percent: ownership.toFixed(1),
    transfers_in_event: 0,
    transfers_out_event: 0,
    chance_of_playing_next_round: null,
    news: '',
    status: 'a',
    ep_next: expected.toFixed(1),
  };
}

const FORM_WINDOW = 5;

/**
 * The bootstrap as it could be known before `event`'s deadline. Ownership is
 * the field sample from the gameweek before. `ep_next` is not archived, so the
 * mean points over the previous five gameweeks stands in for it. Injury flags
 * are not archived either, so every player counts as fit.
 */
export function bootstrapBefore(archive: RivalArchive, event: number): FplBootstrapStatic {
  const ownership = archive.ownershipByEvent.get(event - 1) ?? new Map<number, number>();
  const elements = [...archive.teamByElement].map(([id, team]) => {
    let total = 0;
    let weeks = 0;
    for (let past = Math.max(1, event - FORM_WINDOW); past < event; past += 1) {
      total += archive.pointsByEvent.get(past)?.get(id) ?? 0;
      weeks += 1;
    }
    return makePlayer({
      id,
      team,
      ownership: ownership.get(id) ?? 0,
      expected: weeks === 0 ? 0 : total / weeks,
    });
  });
  return { elements, teams: [], events: [], element_types: [] };
}

/** One placeholder fixture per club playing in `event`, enough for the fixture check. */
export function fixturesFor(archive: RivalArchive, event: number): FplFixture[] {
  return [...(archive.teamsPlayingByEvent.get(event) ?? [])].map((team) => ({
    id: team,
    event,
    finished: false,
    kickoff_time: null,
    team_h: team,
    team_a: team,
    team_h_score: null,
    team_a_score: null,
    team_h_difficulty: 3,
    team_a_difficulty: 3,
  }));
}

/** The season data as it stood before `event`'s deadline: earlier gameweeks only. */
export function seasonBefore(data: RivalSeasonData, event: number): RivalSeasonData {
  return {
    entryId: data.entryId,
    history: {
      current: data.history.current.filter((row) => row.event < event),
      past: data.history.past,
      chips: data.history.chips.filter((chip) => chip.event < event),
    },
    transfers: data.transfers.filter((transfer) => transfer.event < event),
    picksByEvent: Object.fromEntries(
      Object.entries(data.picksByEvent).filter(([key]) => Number(key) < event)
    ),
  };
}
