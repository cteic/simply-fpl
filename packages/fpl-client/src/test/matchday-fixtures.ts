import type {
  FplBootstrapStatic,
  FplEntryGameweekPicks,
  FplEntryPick,
  FplExplain,
  FplFixture,
  FplLiveElement,
  FplLiveGameweek,
  FplPlayer,
} from '@simplyfpl/types';

import { predictBonusPoints } from '../bonus-points';
import type { BonusPrediction } from '../bonus-points';

// Every name, team, squad and score in this file is invented.
export const GW = 19;
export const HOME_TEAM = 1;
export const LATE_TEAM = 2;
export const TRIPLE_CAPTAIN = '3xc';
export const BENCH_BOOST = 'bboost';

// 1 GK, 4 DEF, 4 MID, 2 FWD, then a bench of GK, DEF, MID, FWD.
export const FOUR_FOUR_TWO = [1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 1, 2, 3, 4];
// 1 GK, 3 DEF, 5 MID, 2 FWD, then a bench of GK, FWD, DEF, MID.
export const THREE_FIVE_TWO = [1, 2, 2, 2, 3, 3, 3, 3, 3, 4, 4, 1, 4, 2, 3];
// 1 GK, 5 DEF, 4 MID, 1 FWD, then a bench of GK, DEF, MID, FWD.
export const FIVE_FOUR_ONE = [1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 4, 1, 2, 3, 4];

export const SQUAD = Array.from({ length: 15 }, (_, i) => i + 1);
export const STARTER_MID = 6;
export const SECOND_MID = 7;
export const VICE = 9;
export const CAPTAIN = 10;
export const FIRST_SUB = 13;
export const SECOND_SUB = 14;
export const THIRD_SUB = 15;

const SURNAMES = [
  'Ardley',
  'Brannock',
  'Corvane',
  'Dunmore',
  'Eskell',
  'Farrow',
  'Glaive',
  'Hollin',
  'Ivers',
  'Jessop',
  'Kettle',
  'Lorne',
  'Marrin',
  'Nesbit',
  'Orrell',
];

export type Stats = FplLiveElement['stats'];
export type MatchState = 'upcoming' | 'in-play' | 'provisional' | 'finished';

function player(id: number, elementType: number, team: number): FplPlayer {
  return {
    id,
    web_name: SURNAMES[(id - 1) % SURNAMES.length] ?? `Player ${id}`,
    first_name: 'Synthetic',
    second_name: `Player ${id}`,
    team,
    element_type: elementType,
    now_cost: 50,
    total_points: 0,
    event_points: 0,
    selected_by_percent: '0',
    transfers_in_event: 0,
    transfers_out_event: 0,
    chance_of_playing_next_round: null,
    news: '',
  };
}

export function bootstrapFor(
  types: number[] = FOUR_FOUR_TWO,
  lateTeamIds: number[] = []
): FplBootstrapStatic {
  return {
    elements: SQUAD.map((id) =>
      player(id, types[id - 1] ?? 3, lateTeamIds.includes(id) ? LATE_TEAM : HOME_TEAM)
    ),
    teams: [],
    events: [],
    element_types: [],
  };
}

export function element(
  id: number,
  stats: Partial<Stats> = {},
  explain: FplExplain[] = []
): FplLiveElement {
  return {
    id,
    stats: {
      minutes: 90,
      goals_scored: 0,
      assists: 0,
      clean_sheets: 0,
      goals_conceded: 0,
      yellow_cards: 0,
      red_cards: 0,
      saves: 0,
      bonus: 0,
      bps: 0,
      total_points: 2,
      clearances_blocks_interceptions: 0,
      tackles: 0,
      ...stats,
    },
    explain,
  };
}

export const DID_NOT_PLAY: Partial<Stats> = { minutes: 0, total_points: 0 };

/** A feed for the whole squad: 90 minutes and 2 points each unless overridden. */
export function feed(
  overrides: Record<number, Partial<Stats>> = {},
  ids: number[] = SQUAD
): FplLiveGameweek {
  return { elements: ids.map((id) => element(id, overrides[id])) };
}

interface SquadOptions {
  chip?: string | null;
  hit?: number;
  captain?: number;
  vice?: number;
}

export function squad(options: SquadOptions = {}): FplEntryGameweekPicks {
  const chip = options.chip ?? null;
  const captain = options.captain ?? CAPTAIN;
  const vice = options.vice ?? VICE;
  const benchMultiplier = chip === BENCH_BOOST ? 1 : 0;
  const captainMultiplier = chip === TRIPLE_CAPTAIN ? 3 : 2;
  const picks: FplEntryPick[] = SQUAD.map((id) => {
    const baseMultiplier = id <= 11 ? 1 : benchMultiplier;
    return {
      element: id,
      position: id,
      multiplier: id === captain ? captainMultiplier : baseMultiplier,
      is_captain: id === captain,
      is_vice_captain: id === vice,
    };
  });
  return {
    active_chip: chip,
    automatic_subs: [],
    entry_history: {
      event: GW,
      points: 0,
      total_points: 0,
      rank: 1,
      rank_sort: 1,
      overall_rank: 1,
      event_transfers: 0,
      event_transfers_cost: options.hit ?? 0,
      points_on_bench: 0,
    },
    picks,
  };
}

export function fixture(id: number, teams: [number, number], state: MatchState): FplFixture {
  const isOver = state === 'finished' || state === 'provisional';
  return {
    id,
    event: GW,
    started: state !== 'upcoming',
    finished: state === 'finished',
    finished_provisional: isOver,
    kickoff_time: `2026-12-2${id}T15:00:00Z`,
    team_h: teams[0],
    team_a: teams[1],
    team_h_score: state === 'upcoming' ? null : 0,
    team_a_score: state === 'upcoming' ? null : 0,
    team_h_difficulty: 3,
    team_a_difficulty: 3,
  };
}

export function positionOf(picks: FplEntryGameweekPicks, id: number): number {
  return picks.picks.find((p) => p.element === id)?.position ?? 0;
}

export function multiplierOf(picks: FplEntryGameweekPicks, id: number): number {
  return picks.picks.find((p) => p.element === id)?.multiplier ?? -1;
}

export function minutesExplain(fixtureId: number, minutes: number, bonus?: number): FplExplain[] {
  const stats = [{ identifier: 'minutes', points: minutes >= 60 ? 2 : 1, value: minutes }];
  if (bonus !== undefined) stats.push({ identifier: 'bonus', points: bonus, value: bonus });
  return [{ fixture: fixtureId, stats }];
}

export function bonusValues(map: Map<number, BonusPrediction>, ids: number[]): number[] {
  return ids.map((id) => map.get(id)?.bonus ?? 0);
}

export function predictFromBps(bps: number[]): Map<number, BonusPrediction> {
  const live: FplLiveGameweek = {
    elements: bps.map((value, index) =>
      element(index + 1, { minutes: 60, bps: value }, minutesExplain(1, 60))
    ),
  };
  return predictBonusPoints(live, [fixture(1, [HOME_TEAM, LATE_TEAM], 'in-play')], bootstrapFor());
}
