import type {
  FplBootstrapStatic,
  FplEntryGameweekPicks,
  FplFixture,
  FplLeague,
  FplLeagueStanding,
  FplLiveElement,
  FplLiveGameweek,
  FplPlayer,
  PredictionAnswers,
  PredictionOutcome,
  PredictionQuestion,
  PredictionRound,
  PredictionSettlement,
  PredictionTemplate,
} from '@simplyfpl/types';

import { settleRound } from '../prediction-settlement';
import { buildPredictionRound } from '../predictions';
import {
  loadArchiveBootstrap,
  loadArchiveFixtures,
  loadArchiveLeagueAfter,
  loadArchiveLive,
  loadArchivePicks,
} from './prediction-archive';

/** Everything one gameweek needs: the build inputs, then the results to settle with. */
export interface Inputs {
  league: FplLeague;
  picksByEntry: Record<number, FplEntryGameweekPicks>;
  bootstrap: FplBootstrapStatic;
  fixtures: FplFixture[];
  live: FplLiveGameweek;
  standingsAfter: FplLeagueStanding[];
}

/** The table before the deadline comes from the previous gameweek's totals. */
export function archiveInputs(gw: number): Inputs {
  return {
    league: loadArchiveLeagueAfter(gw - 1),
    picksByEntry: loadArchivePicks(gw),
    bootstrap: loadArchiveBootstrap(),
    fixtures: loadArchiveFixtures(gw),
    live: loadArchiveLive(gw),
    standingsAfter: loadArchiveLeagueAfter(gw).standings.results,
  };
}

const SYNTHETIC_GW = 5;

function player(id: number, team: number, elementType: number): FplPlayer {
  return {
    id,
    web_name: `Player ${id}`,
    first_name: 'Player',
    second_name: `${id}`,
    team,
    element_type: elementType,
    now_cost: 50,
    total_points: 20,
    event_points: 0,
    selected_by_percent: '5.0',
    transfers_in_event: 0,
    transfers_out_event: 0,
    chance_of_playing_next_round: null,
    news: '',
    status: 'a',
  };
}

function squad(elements: number[], captain: number): FplEntryGameweekPicks {
  return {
    active_chip: null,
    automatic_subs: [],
    entry_history: {
      event: SYNTHETIC_GW,
      points: 0,
      total_points: 0,
      rank: 1,
      rank_sort: 1,
      overall_rank: 1,
      event_transfers: 0,
      event_transfers_cost: 0,
      points_on_bench: 0,
    },
    picks: elements.map((element, index) => ({
      element,
      position: index + 1,
      multiplier: element === captain ? 2 : 1,
      is_captain: element === captain,
      is_vice_captain: false,
    })),
  };
}

type StandingValues = [entry: number, rank: number, total: number, eventTotal: number];

function standing([entry, rank, total, eventTotal]: StandingValues): FplLeagueStanding {
  return {
    id: entry,
    entry,
    entry_name: `Team ${entry}`,
    player_name: `Manager ${entry}`,
    rank,
    last_rank: rank,
    rank_sort: rank,
    total,
    event_total: eventTotal,
  };
}

type Pair = [home: number, away: number];

function fixture(id: number, teams: Pair, score: Pair): FplFixture {
  return {
    id,
    event: SYNTHETIC_GW,
    started: true,
    finished: true,
    finished_provisional: true,
    kickoff_time: '2026-09-12T14:00:00Z',
    team_h: teams[0],
    team_a: teams[1],
    team_h_score: score[0],
    team_a_score: score[1],
    team_h_difficulty: 3,
    team_a_difficulty: 3,
  };
}

export function liveElement(id: number, stats: Partial<FplLiveElement['stats']>): FplLiveElement {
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
    explain: [],
  };
}

function syntheticBootstrap(): FplBootstrapStatic {
  return {
    elements: [player(1, 1, 1), player(2, 1, 2), player(3, 2, 3), player(4, 2, 4), player(5, 3, 3)],
    teams: [1, 2, 3, 4].map((id) => ({
      id,
      name: `Club ${id}`,
      short_name: `C${id}`,
      code: id,
    })),
    events: [
      {
        id: SYNTHETIC_GW,
        name: `Gameweek ${SYNTHETIC_GW}`,
        deadline_time: '2026-09-12T10:00:00Z',
        is_current: true,
        is_next: false,
        is_previous: false,
        average_entry_score: 50,
        highest_score: null,
        finished: false,
      },
    ],
    element_types: [],
  };
}

/**
 * A hand-built league. Team 1 hosts team 2 (fixture 501, 1-0) and team 3 hosts
 * team 4 (fixture 502, 2-2). Striker 4 is everyone's pick and the usual
 * captain, and scores 9. Midfielder 5 has one owner and scores a goal.
 */
export function syntheticInputs(managers: number): Inputs {
  const squads: [number, FplEntryGameweekPicks][] = [
    [11, squad([1, 2, 3, 4], 4)],
    [12, squad([1, 2, 4], 4)],
    [13, squad([2, 3, 4, 5], 3)],
  ];
  const before = [standing([11, 1, 300, 0]), standing([12, 2, 290, 0]), standing([13, 3, 289, 0])];
  const after = [
    standing([11, 1, 360, 60]),
    standing([12, 3, 330, 40]),
    standing([13, 2, 344, 55]),
  ];
  return {
    league: {
      league: {
        id: 77,
        name: 'Test league',
        created: '2026-08-01T00:00:00Z',
        admin_entry: 11,
        start_event: 1,
        league_type: 'x',
      },
      standings: { has_next: false, page: 1, results: before.slice(0, managers) },
    },
    picksByEntry: Object.fromEntries(squads.slice(0, managers)),
    bootstrap: syntheticBootstrap(),
    fixtures: [fixture(501, [1, 2], [1, 0]), fixture(502, [3, 4], [2, 2])],
    live: {
      elements: [
        liveElement(1, { clean_sheets: 1, total_points: 6 }),
        liveElement(2, { clean_sheets: 1, total_points: 6 }),
        liveElement(3, {}),
        liveElement(4, { goals_scored: 2, total_points: 9 }),
        liveElement(5, { goals_scored: 1, total_points: 7 }),
      ],
    },
    standingsAfter: after.slice(0, managers),
  };
}

export function build(inputs: Inputs): PredictionRound {
  return buildPredictionRound(inputs);
}

export function settle(round: PredictionRound, inputs: Inputs): PredictionSettlement {
  return settleRound(round, {
    liveGw: inputs.live,
    standings: inputs.standingsAfter,
    fixtures: inputs.fixtures,
  });
}

/** The same data with every list, and the picks record, built back to front. */
export function reversed(inputs: Inputs): Inputs {
  const entries = Object.keys(inputs.picksByEntry).map(Number).reverse();
  const picksByEntry: Record<string, FplEntryGameweekPicks> = {};
  for (const entry of entries) {
    const picks = inputs.picksByEntry[entry];
    if (picks) picksByEntry[`${entry}`] = { ...picks, picks: [...picks.picks].reverse() };
  }
  return {
    ...inputs,
    league: {
      ...inputs.league,
      standings: {
        ...inputs.league.standings,
        results: [...inputs.league.standings.results].reverse(),
      },
    },
    picksByEntry,
    bootstrap: {
      ...inputs.bootstrap,
      elements: [...inputs.bootstrap.elements].reverse(),
      teams: [...inputs.bootstrap.teams].reverse(),
    },
    fixtures: [...inputs.fixtures].reverse(),
  };
}

/** Only the managers with the lowest entry ids, as if they were their own league. */
export function subLeague(inputs: Inputs, size: number): Inputs {
  const keep = new Set(
    Object.keys(inputs.picksByEntry)
      .map(Number)
      .sort((a, b) => a - b)
      .slice(0, size)
  );
  return {
    ...inputs,
    league: {
      ...inputs.league,
      standings: {
        ...inputs.league.standings,
        results: inputs.league.standings.results.filter((row) => keep.has(row.entry)),
      },
    },
    picksByEntry: Object.fromEntries(
      Object.entries(inputs.picksByEntry).filter(([entry]) => keep.has(Number(entry)))
    ),
  };
}

export function question<T extends PredictionTemplate>(
  round: PredictionRound,
  template: T
): Extract<PredictionQuestion, { template: T }> {
  const isTemplate = (
    candidate: PredictionQuestion
  ): candidate is Extract<PredictionQuestion, { template: T }> => candidate.template === template;
  const found = round.questions.find(isTemplate);
  if (!found) throw new Error(`the round has no ${template} question`);
  return found;
}

function describeOutcome(outcome: PredictionOutcome): string {
  if (outcome.status === 'pending') return 'pending';
  if (outcome.status === 'void') return `void ${outcome.reason}`;
  return outcome.correctOptionIds.join('+');
}

export function describeOutcomes(settlement: PredictionSettlement): string {
  return settlement.outcomes.map(describeOutcome).join(' | ');
}

/** Answers written in question order, as the feature file lists them. */
export function answersFrom(round: PredictionRound, listed: string): PredictionAnswers {
  const options = listed.split('|').map((option) => option.trim());
  const answers: PredictionAnswers = {};
  round.questions.forEach((roundQuestion, index) => {
    const option = options[index];
    if (option !== undefined) answers[roundQuestion.id] = option;
  });
  return answers;
}

export function numberList(listed: string): number[] {
  return listed.split(',').map((value) => Number(value.trim()));
}
