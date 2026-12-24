import { describe, expect, it } from 'vitest';

import { buildSlimFixtures } from '@simplyfpl/fpl-client';
import type {
  FplBootstrapStatic,
  FplEntry,
  FplEntryGameweekPicks,
  FplExplain,
  FplFixture,
  FplLiveElement,
} from '@simplyfpl/types';

import { derivePoints } from './live-rank-derive';

const GAMEWEEK = 19;
const FINISHED_FIXTURE = 1;
const LIVE_FIXTURE = 2;

const BOOTSTRAP: FplBootstrapStatic = { elements: [], teams: [], events: [], element_types: [] };

const ENTRY: FplEntry = {
  id: 1,
  player_first_name: 'Manager',
  player_last_name: 'A',
  name: 'Alias A XI',
  summary_overall_rank: 1000,
  summary_overall_points: 900,
  summary_event_rank: null,
  summary_event_points: 0,
};

function minutesIn(fixture: number, value: number): FplExplain {
  return { fixture, stats: [{ identifier: 'minutes', points: 2, value }] };
}

function makeElement(
  id: number,
  stats: { bps: number; bonus?: number; totalPoints?: number },
  explain: FplExplain[]
): FplLiveElement {
  return {
    id,
    stats: {
      minutes: 30,
      goals_scored: 0,
      assists: 0,
      clean_sheets: 0,
      goals_conceded: 0,
      yellow_cards: 0,
      red_cards: 0,
      saves: 0,
      bonus: stats.bonus ?? 0,
      bps: stats.bps,
      total_points: stats.totalPoints ?? 2,
    },
    explain,
  };
}

// 40 bps and 3 confirmed bonus from finished fixture 1, then 2 bps so far in live fixture 2.
const LIVE_GW = {
  elements: [
    makeElement(1, { bps: 42, bonus: 3, totalPoints: 10 }, [
      {
        fixture: FINISHED_FIXTURE,
        stats: [
          { identifier: 'minutes', points: 2, value: 90 },
          { identifier: 'bonus', points: 3, value: 3 },
        ],
      },
      minutesIn(LIVE_FIXTURE, 30),
    ]),
    makeElement(2, { bps: 15 }, [minutesIn(LIVE_FIXTURE, 30)]),
    makeElement(3, { bps: 9 }, [minutesIn(LIVE_FIXTURE, 30)]),
  ],
};

// The manager captains player 2, the bps leader of the live fixture.
const PICKS: FplEntryGameweekPicks = {
  active_chip: null,
  automatic_subs: [],
  entry_history: {
    event: GAMEWEEK,
    points: 0,
    total_points: 0,
    rank: 1,
    rank_sort: 1,
    overall_rank: 1,
    event_transfers: 0,
    event_transfers_cost: 0,
    points_on_bench: 0,
  },
  picks: [
    { element: 2, position: 1, multiplier: 2, is_captain: true, is_vice_captain: false },
    { element: 3, position: 2, multiplier: 1, is_captain: false, is_vice_captain: false },
  ],
};

function makeRawFixture(id: number, over: Partial<FplFixture>): FplFixture {
  return {
    id,
    event: GAMEWEEK,
    started: true,
    finished: false,
    finished_provisional: false,
    kickoff_time: '2026-12-28T15:00:00Z',
    team_h: 1,
    team_a: 2,
    team_h_score: 0,
    team_a_score: 0,
    team_h_difficulty: 3,
    team_a_difficulty: 3,
    ...over,
  };
}

/** The fixtures as the upstream feed holds them, before the worker slims them. */
const RAW_FIXTURES: FplFixture[] = [
  makeRawFixture(FINISHED_FIXTURE, {
    finished: true,
    finished_provisional: true,
    stats: [{ identifier: 'bps', h: [{ element: 1, value: 40 }], a: [] }],
  }),
  makeRawFixture(LIVE_FIXTURE, {
    stats: [
      { identifier: 'goals_scored', h: [], a: [] },
      {
        identifier: 'bps',
        h: [
          { element: 1, value: 2 },
          { element: 2, value: 15 },
        ],
        a: [{ element: 3, value: 9 }],
      },
    ],
  }),
];

function pointsFor(fixtures: FplFixture[]) {
  return derivePoints({
    ready: { entry: ENTRY, picks: PICKS, liveGw: LIVE_GW, bootstrap: BOOTSTRAP },
    fixtures,
    bootstrap: BOOTSTRAP,
    currentGw: GAMEWEEK,
    subsMode: 'pre',
  });
}

describe('live view points in a double gameweek, from slim fixtures', () => {
  it('projects bonus in the live match on the bps earned in that match', () => {
    const points = pointsFor(buildSlimFixtures(RAW_FIXTURES));

    expect(points.bonusMap.get(2)).toEqual({ bonus: 3, provisional: true });
    expect(points.bonusMap.get(3)).toEqual({ bonus: 2, provisional: true });
    expect(points.bonusMap.get(1)).toEqual({ bonus: 1, provisional: true });
    // Captain: (2 + 3) x 2. Other pick: 2 + 2.
    expect(points.livePoints).toBe(14);
  });

  it('still derives points from a cached slim payload that predates the bps list', () => {
    const cached = buildSlimFixtures(RAW_FIXTURES).map((fixture) => {
      const older = { ...fixture };
      delete older.stats;
      return older;
    });

    const points = pointsFor(cached);

    // No list to read, so the gameweek total ranks the match, as it did before.
    expect(points.bonusMap.get(1)).toEqual({ bonus: 3, provisional: true });
    expect(points.bonusMap.get(2)).toEqual({ bonus: 2, provisional: true });
    expect(points.livePoints).toBe(11);
  });
});
