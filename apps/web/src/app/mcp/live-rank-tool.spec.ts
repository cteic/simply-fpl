import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type {
  FplBootstrapStatic,
  FplEntryGameweekPicks,
  FplEntrySnapshot,
  FplFixture,
  FplLiveElement,
  FplPlayer,
} from '@simplyfpl/types';

import { computeLiveRank } from './live-rank-tool';
import type { LiveRankPayload } from './live-rank-tool';

const feature = await loadFeature('./live-rank-tool.feature');

const API_BASE_URL = 'https://api.test';
const ENTRY_ID = 1234567;
const GW = 3;
// Team 1 has finished. Element 6 is a team 2 midfielder.
const EARLY_TEAM = 1;
const LATE_TEAM = 2;
const STARTER_MID = 6;
// The bench defender ahead of him did not play, so the bench midfielder is first in line.
const BENCH_DEF_UNUSED = 13;
const BENCH_MID = 14;
const BENCH_MID_POINTS = 8;

// 1 GK, 4 DEF, 4 MID, 2 FWD, then a bench of GK, DEF, MID, FWD.
const ELEMENT_TYPES = [1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 1, 2, 3, 4];
const SQUAD = Array.from({ length: 15 }, (_, i) => i + 1);

type MatchState = 'upcoming' | 'in-play';

function player(id: number): FplPlayer {
  return {
    id,
    web_name: `P${id}`,
    first_name: 'Test',
    second_name: `Player ${id}`,
    team: id === STARTER_MID ? LATE_TEAM : EARLY_TEAM,
    element_type: ELEMENT_TYPES[id - 1] ?? 3,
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

function bootstrap(): FplBootstrapStatic {
  return {
    elements: SQUAD.map(player),
    teams: [],
    element_types: [],
    events: [
      {
        id: GW,
        name: `Gameweek ${GW}`,
        deadline_time: '2026-08-28T17:30:00Z',
        is_current: true,
        is_next: false,
        is_previous: false,
        average_entry_score: 50,
        highest_score: 120,
        finished: false,
      },
    ],
  };
}

function picks(): FplEntryGameweekPicks {
  return {
    active_chip: null,
    automatic_subs: [],
    entry_history: {
      event: GW,
      points: 0,
      total_points: 0,
      rank: 0,
      rank_sort: 0,
      overall_rank: 100_000,
      event_transfers: 0,
      event_transfers_cost: 0,
      points_on_bench: 0,
    },
    picks: SQUAD.map((element) => ({
      element,
      position: element,
      multiplier: element <= 11 ? 1 : 0,
      is_captain: false,
      is_vice_captain: false,
    })),
  };
}

function snapshot(): FplEntrySnapshot {
  return {
    bootstrap: bootstrap(),
    entry: {
      id: ENTRY_ID,
      player_first_name: 'Ada',
      player_last_name: 'Lovelace',
      name: 'Analytical Engine FC',
      summary_overall_rank: 100_000,
      summary_overall_points: 140,
      summary_event_rank: 900,
      summary_event_points: 62,
    },
    picks: picks(),
    gw: GW,
    picksAvailable: true,
  };
}

function liveEl(id: number): FplLiveElement {
  const isBlank = id === STARTER_MID || id === BENCH_DEF_UNUSED;
  const points = id === BENCH_MID ? BENCH_MID_POINTS : 2;
  return {
    id,
    stats: {
      minutes: isBlank ? 0 : 90,
      goals_scored: 0,
      assists: 0,
      clean_sheets: 0,
      goals_conceded: 0,
      yellow_cards: 0,
      red_cards: 0,
      saves: 0,
      bonus: 0,
      bps: 0,
      total_points: isBlank ? 0 : points,
      clearances_blocks_interceptions: 0,
      tackles: 0,
    },
    explain: [],
  };
}

function fixture(id: number, teams: [number, number], state: MatchState | 'finished'): FplFixture {
  const isOver = state === 'finished';
  return {
    id,
    event: GW,
    started: state !== 'upcoming',
    finished: isOver,
    finished_provisional: isOver,
    kickoff_time: `2026-08-2${id}T15:00:00Z`,
    team_h: teams[0],
    team_a: teams[1],
    team_h_score: state === 'upcoming' ? null : 0,
    team_a_score: state === 'upcoming' ? null : 0,
    team_h_difficulty: 3,
    team_a_difficulty: 3,
  };
}

interface Harness {
  lateMatch: MatchState;
  urls: string[];
  payload: LiveRankPayload | null;
}

async function askForLiveRank(harness: Harness): Promise<LiveRankPayload> {
  async function fetchJson(url: string): Promise<unknown> {
    harness.urls.push(url);
    if (url === `${API_BASE_URL}/snapshot/entry/${ENTRY_ID}`) return snapshot();
    if (url === `${API_BASE_URL}/fpl/event/${GW}/live/`) return { elements: SQUAD.map(liveEl) };
    if (url === `${API_BASE_URL}/fpl/fixtures-slim?event=${GW}`) {
      return [
        fixture(1, [EARLY_TEAM, 3], 'finished'),
        fixture(2, [LATE_TEAM, 4], harness.lateMatch),
      ];
    }
    throw new Error(`Unexpected fetch: ${url}`);
  }
  return computeLiveRank(ENTRY_ID, { apiBaseUrl: API_BASE_URL, fetchJson });
}

function freshHarness(): Harness {
  return { lateMatch: 'upcoming', urls: [], payload: null };
}

describeFeature(feature, (f) => {
  f.Scenario(
    "The tool asks the worker for the gameweek's fixtures",
    ({ Given, And, When, Then }) => {
      const harness = freshHarness();

      Given('a squad whose starting midfielder is on 0 minutes', () => {
        expect(liveEl(STARTER_MID).stats.minutes).toBe(0);
      });
      And('his match has not kicked off', () => {
        harness.lateMatch = 'upcoming';
      });
      When('an agent asks for the live rank', async () => {
        harness.payload = await askForLiveRank(harness);
      });
      Then('the worker is asked for the fixtures of gameweek 3', () => {
        expect(harness.urls).toContain(`${API_BASE_URL}/fpl/fixtures-slim?event=3`);
      });
    }
  );

  f.Scenario(
    'A starter whose match has not kicked off is not substituted',
    ({ Given, And, When, Then }) => {
      const harness = freshHarness();

      Given('a squad whose starting midfielder is on 0 minutes', () => {
        expect(liveEl(STARTER_MID).stats.minutes).toBe(0);
      });
      And('his match has not kicked off', () => {
        harness.lateMatch = 'upcoming';
      });
      When('an agent asks for the live rank', async () => {
        harness.payload = await askForLiveRank(harness);
      });
      Then('the points after autosubs equal the live points', () => {
        expect(harness.payload?.livePointsAfterAutosubs).toBe(harness.payload?.livePoints);
      });
    }
  );

  f.Scenario(
    'A starter on 0 minutes whose match is in progress is substituted',
    ({ Given, And, When, Then }) => {
      const harness = freshHarness();

      Given('a squad whose starting midfielder is on 0 minutes', () => {
        expect(liveEl(STARTER_MID).stats.minutes).toBe(0);
      });
      And('his match is in progress', () => {
        harness.lateMatch = 'in-play';
      });
      When('an agent asks for the live rank', async () => {
        harness.payload = await askForLiveRank(harness);
      });
      Then("the points after autosubs include the bench midfielder's 8 points", () => {
        const live = harness.payload?.livePoints ?? 0;
        expect(harness.payload?.livePointsAfterAutosubs).toBe(live + BENCH_MID_POINTS);
      });
    }
  );
});
