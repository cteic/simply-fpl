import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type {
  FplBootstrapStatic,
  FplEntryGameweekPicks,
  FplEntryPick,
  FplFixture,
  FplLiveGameweek,
  FplPlayer,
} from '@simplyfpl/types';

import { computeHeadToHead } from './head-to-head';
import type { HeadToHead, HeadToHeadSwing, HeadToHeadSwingEventType } from './head-to-head';

const feature = await loadFeature('./head-to-head.feature');

const GAMEWEEK = 20;

const GK = 1;
const DEF = 2;
const MID = 3;
const FWD = 4;

// Team 1 has finished. Teams 3 and 5 play later today, team 7 tomorrow.
const FINISHED_TEAM = 1;
const TEAM_1500 = 3;
const TEAM_1730 = 5;
const TEAM_TOMORROW = 7;
const FIXTURE_1500 = 2;

interface LiveLine {
  minutes: number;
  points: number;
}

interface PlayerSpot {
  type: number;
  team: number;
}

interface World {
  players: Map<number, FplPlayer>;
  live: Map<number, LiveLine>;
  fixtures: FplFixture[];
  yours: FplEntryGameweekPicks;
  theirs: FplEntryGameweekPicks;
}

function makePlayer(id: number, elementType: number, team: number): FplPlayer {
  return {
    id,
    web_name: `P${id}`,
    first_name: 'Test',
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

interface FixtureSpec {
  id: number;
  teamH: number;
  kickoff: string;
  state: 'finished' | 'upcoming';
}

function makeFixture({ id, teamH, kickoff, state }: FixtureSpec): FplFixture {
  return {
    id,
    event: GAMEWEEK,
    started: state !== 'upcoming',
    finished: state === 'finished',
    finished_provisional: state === 'finished',
    kickoff_time: kickoff,
    team_h: teamH,
    team_a: teamH + 1,
    team_h_score: state === 'upcoming' ? null : 0,
    team_a_score: state === 'upcoming' ? null : 0,
    team_h_difficulty: 3,
    team_a_difficulty: 3,
  };
}

function makePick(element: number, position: number, multiplier: number): FplEntryPick {
  return { element, position, multiplier, is_captain: false, is_vice_captain: false };
}

// 4-4-2: GK 1, DEF 2-5, MID 6-9, FWD 10-11. Bench: GK 12, DEF 13, MID 14, FWD 15.
// Captain 10, vice-captain 9.
function standardPicks(): FplEntryGameweekPicks {
  const picks: FplEntryPick[] = [];
  for (let id = 1; id <= 15; id++) picks.push(makePick(id, id, id <= 11 ? 1 : 0));
  return {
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
    picks: picks.map((p) => {
      if (p.element === 10) return { ...p, multiplier: 2, is_captain: true };
      if (p.element === 9) return { ...p, is_vice_captain: true };
      return p;
    }),
  };
}

const STANDARD_TYPES = [GK, DEF, DEF, DEF, DEF, MID, MID, MID, MID, FWD, FWD, GK, DEF, MID, FWD];

/** Two identical squads whose 15 players have all finished on 90 minutes and 2 points. */
function makeWorld(): World {
  const players = new Map<number, FplPlayer>();
  const live = new Map<number, LiveLine>();
  STANDARD_TYPES.forEach((type, index) => {
    const id = index + 1;
    players.set(id, makePlayer(id, type, FINISHED_TEAM));
    live.set(id, { minutes: 90, points: 2 });
  });
  return {
    players,
    live,
    fixtures: [
      makeFixture({
        id: 4,
        teamH: TEAM_TOMORROW,
        kickoff: '2026-12-27T14:00:00Z',
        state: 'upcoming',
      }),
      makeFixture({ id: 3, teamH: TEAM_1730, kickoff: '2026-12-26T17:30:00Z', state: 'upcoming' }),
      makeFixture({
        id: FIXTURE_1500,
        teamH: TEAM_1500,
        kickoff: '2026-12-26T15:00:00Z',
        state: 'upcoming',
      }),
      makeFixture({
        id: 1,
        teamH: FINISHED_TEAM,
        kickoff: '2026-12-26T12:30:00Z',
        state: 'finished',
      }),
    ],
    yours: standardPicks(),
    theirs: standardPicks(),
  };
}

function setLive(world: World, id: number, line: LiveLine): void {
  world.live.set(id, line);
}

/** Put a player in a team, on 0 minutes and 0 points. */
function placePlayer(world: World, id: number, spot: PlayerSpot): void {
  world.players.set(id, makePlayer(id, spot.type, spot.team));
  setLive(world, id, { minutes: 0, points: 0 });
}

function swapIn(picks: FplEntryGameweekPicks, outId: number, inId: number): void {
  picks.picks = picks.picks.map((p) => (p.element === outId ? { ...p, element: inId } : p));
}

function setCaptain(picks: FplEntryGameweekPicks, captainId: number, multiplier: number): void {
  picks.picks = picks.picks.map((p) => {
    if (p.element === captainId) {
      return { ...p, multiplier, is_captain: true, is_vice_captain: false };
    }
    if (p.is_captain) return { ...p, multiplier: 1, is_captain: false };
    return p;
  });
}

function setFixtureLive(world: World, fixtureId: number, score: [number, number]): void {
  world.fixtures = world.fixtures.map((f) =>
    f.id === fixtureId ? { ...f, started: true, team_h_score: score[0], team_a_score: score[1] } : f
  );
}

function compute(world: World): HeadToHead {
  const bootstrap: FplBootstrapStatic = {
    elements: [...world.players.values()],
    teams: [1, 2, 3, 4, 5, 6, 7, 8].map((id) => ({
      id,
      name: `Team ${id}`,
      short_name: `T${id}`,
      code: id * 10,
    })),
    events: [],
    element_types: [],
  };
  const liveGw: FplLiveGameweek = {
    elements: [...world.live.entries()].map(([id, line]) => ({
      id,
      stats: {
        minutes: line.minutes,
        goals_scored: 0,
        assists: 0,
        clean_sheets: 0,
        goals_conceded: 0,
        yellow_cards: 0,
        red_cards: 0,
        saves: 0,
        bonus: 0,
        bps: 0,
        total_points: line.points,
        clearances_blocks_interceptions: 0,
        tackles: 0,
      },
      explain: [],
    })),
  };
  return computeHeadToHead({
    yourPicks: world.yours,
    theirPicks: world.theirs,
    bootstrap,
    liveGw,
    fixtures: world.fixtures,
  });
}

function swingFor(result: HeadToHead, elementId: number): HeadToHeadSwing {
  const swing = result.swings.find((s) => s.elementId === elementId);
  if (!swing) throw new Error(`no swing for element ${elementId}`);
  return swing;
}

function eventFor(result: HeadToHead, elementId: number, type: HeadToHeadSwingEventType) {
  const event = swingFor(result, elementId).events.find((e) => e.type === type);
  if (!event) throw new Error(`no ${type} event for element ${elementId}`);
  return event;
}

function eventTypes(result: HeadToHead, elementId: number): HeadToHeadSwingEventType[] {
  return swingFor(result, elementId).events.map((e) => e.type);
}

describeFeature(feature, ({ Scenario }) => {
  Scenario('A player both managers start cancels out', ({ Given, When, Then, And }) => {
    const world = makeWorld();
    let result: HeadToHead;

    Given('both managers start the same midfielder who is yet to play', () => {
      placePlayer(world, 9, { type: MID, team: TEAM_1500 });
    });

    When('I compute the head-to-head', () => {
      result = compute(world);
    });

    Then('the gap is 0', () => {
      expect(result.gap).toBe(0);
    });

    And('there are no swings', () => {
      expect(result.swings).toEqual([]);
      expect(result.remaining).toEqual({ you: 0, them: 0 });
    });
  });

  Scenario(
    'Captain against plain starter gives a net multiplier of 1',
    ({ Given, When, Then, And }) => {
      const world = makeWorld();
      let result: HeadToHead;

      Given('I captain a forward the rival only starts', () => {
        placePlayer(world, 10, { type: FWD, team: TEAM_1500 });
      });

      And('the rival captains a forward I only start', () => {
        placePlayer(world, 11, { type: FWD, team: TEAM_1730 });
        setCaptain(world.theirs, 11, 2);
      });

      When('I compute the head-to-head', () => {
        result = compute(world);
      });

      Then('my captain is a swing for me with a net multiplier of 1', () => {
        const swing = swingFor(result, 10);
        expect(swing.side).toBe('you');
        expect(swing.yourMultiplier).toBe(2);
        expect(swing.theirMultiplier).toBe(1);
        expect(swing.netMultiplier).toBe(1);
      });

      And('one goal from my captain moves the gap by 4', () => {
        expect(eventFor(result, 10, 'goal').points).toBe(4);
      });

      And("the rival's captain is a swing for them with a net multiplier of -1", () => {
        const swing = swingFor(result, 11);
        expect(swing.side).toBe('them');
        expect(swing.netMultiplier).toBe(-1);
      });

      And("one goal from the rival's captain moves the gap by -4", () => {
        expect(eventFor(result, 11, 'goal').points).toBe(-4);
      });
    }
  );

  Scenario('Triple Captain triples the captain', ({ Given, When, Then, And }) => {
    const world = makeWorld();
    let result: HeadToHead;

    Given('I play Triple Captain on a forward the rival only starts', () => {
      world.yours.active_chip = '3xc';
      setCaptain(world.yours, 10, 3);
      setCaptain(world.theirs, 11, 2);
    });

    And('that forward has 5 points in a live match', () => {
      placePlayer(world, 10, { type: FWD, team: TEAM_1500 });
      setFixtureLive(world, FIXTURE_1500, [1, 0]);
      setLive(world, 10, { minutes: 60, points: 5 });
    });

    When('I compute the head-to-head', () => {
      result = compute(world);
    });

    Then('the gap is 8', () => {
      // You: 3 x 5 + 2. Them: 5 + 2 x 2.
      expect(result.gap).toBe(8);
    });

    And('my captain is a swing for me with a net multiplier of 2', () => {
      const swing = swingFor(result, 10);
      expect(swing.side).toBe('you');
      expect(swing.yourMultiplier).toBe(3);
      expect(swing.netMultiplier).toBe(2);
      expect(swing.status).toBe('live');
    });

    And('one goal from my captain moves the gap by 8', () => {
      expect(eventFor(result, 10, 'goal').points).toBe(8);
    });
  });

  Scenario('Bench Boost counts the bench', ({ Given, When, Then, And }) => {
    const world = makeWorld();
    let result: HeadToHead;

    Given('I play Bench Boost and the rival does not', () => {
      world.yours.active_chip = 'bboost';
      world.yours.picks = world.yours.picks.map((p) =>
        p.position > 11 ? { ...p, multiplier: 1 } : p
      );
    });

    And('my bench has scored 10 points with one bench midfielder yet to play', () => {
      placePlayer(world, 14, { type: MID, team: TEAM_1730 });
      setLive(world, 15, { minutes: 90, points: 6 });
    });

    When('I compute the head-to-head', () => {
      result = compute(world);
    });

    Then('the gap is 10', () => {
      expect(result.gap).toBe(10);
    });

    And('my bench midfielder is a swing for me with a net multiplier of 1', () => {
      const swing = swingFor(result, 14);
      expect(swing.side).toBe('you');
      expect(swing.yourMultiplier).toBe(1);
      expect(swing.theirMultiplier).toBe(0);
      expect(result.remaining).toEqual({ you: 1, them: 0 });
    });
  });

  Scenario(
    'A benched differential comes on through a projected autosub',
    ({ Given, When, Then, And }) => {
      const world = makeWorld();
      let result: HeadToHead;

      Given('a midfielder both managers start has finished without playing', () => {
        setLive(world, 6, { minutes: 0, points: 0 });
      });

      And('my first outfield substitute is a defender who is yet to play', () => {
        placePlayer(world, 13, { type: DEF, team: TEAM_1500 });
      });

      And("the rival's substitute has already scored 2 points", () => {
        // Their first outfield substitute blanked, so their bench midfielder (2 points) comes on.
        placePlayer(world, 16, { type: DEF, team: FINISHED_TEAM });
        swapIn(world.theirs, 13, 16);
      });

      When('I compute the head-to-head', () => {
        result = compute(world);
      });

      Then('the gap is -2', () => {
        expect(result.gap).toBe(-2);
      });

      And('my substitute defender is a swing for me with a net multiplier of 1', () => {
        const swing = swingFor(result, 13);
        expect(swing.side).toBe('you');
        expect(swing.yourMultiplier).toBe(1);
        expect(swing.theirMultiplier).toBe(0);
        expect(result.swings).toHaveLength(1);
      });

      And('one goal from my substitute defender moves the gap by 6', () => {
        const goal = eventFor(result, 13, 'goal');
        expect(goal.points).toBe(6);
        expect(goal.decisive).toBe(true);
      });
    }
  );

  Scenario(
    'A swing is decisive only when it alone changes who leads',
    ({ Given, When, Then, And }) => {
      const world = makeWorld();
      let result: HeadToHead;

      Given('I trail by 4 points', () => {
        // The rival keeps finished players 8 and 11 (2 points each); I swap both out.
        swapIn(world.yours, 8, 20);
        swapIn(world.yours, 11, 21);
      });

      And('I own a differential midfielder and a differential forward who are yet to play', () => {
        placePlayer(world, 20, { type: MID, team: TEAM_1500 });
        placePlayer(world, 21, { type: FWD, team: TEAM_1730 });
      });

      When('I compute the head-to-head', () => {
        result = compute(world);
      });

      Then('the gap is -4', () => {
        expect(result.gap).toBe(-4);
      });

      And('a goal from the midfielder is decisive', () => {
        expect(eventFor(result, 20, 'goal')).toEqual({ type: 'goal', points: 5, decisive: true });
      });

      And('an assist from the midfielder is not decisive', () => {
        expect(eventFor(result, 20, 'assist').decisive).toBe(false);
      });

      And('a clean sheet from the midfielder is not decisive', () => {
        expect(eventFor(result, 20, 'clean_sheet')).toEqual({
          type: 'clean_sheet',
          points: 1,
          decisive: false,
        });
      });

      And('a goal from the forward, which only draws level, is not decisive', () => {
        expect(eventFor(result, 21, 'goal')).toEqual({ type: 'goal', points: 4, decisive: false });
      });
    }
  );

  Scenario('Swings are ordered by kick-off time', ({ Given, When, Then, And }) => {
    const world = makeWorld();
    let result: HeadToHead;

    Given('my differentials kick off at 17:30 and 15:00 today', () => {
      placePlayer(world, 20, { type: MID, team: TEAM_1730 });
      placePlayer(world, 21, { type: FWD, team: TEAM_1500 });
      swapIn(world.yours, 8, 20);
      swapIn(world.yours, 11, 21);
    });

    And("the rival's differential kicks off tomorrow", () => {
      placePlayer(world, 22, { type: MID, team: TEAM_TOMORROW });
      swapIn(world.theirs, 9, 22);
    });

    When('I compute the head-to-head', () => {
      result = compute(world);
    });

    Then('the swings are listed in kick-off order', () => {
      expect(result.swings.map((s) => s.elementId)).toEqual([21, 20, 22]);
      expect(result.swings.map((s) => s.kickoffTime)).toEqual([
        '2026-12-26T15:00:00Z',
        '2026-12-26T17:30:00Z',
        '2026-12-27T14:00:00Z',
      ]);
    });

    And('2 of my differentials and 1 of theirs remain', () => {
      expect(result.remaining).toEqual({ you: 2, them: 1 });
    });
  });

  Scenario(
    'A captain who blanks hands the armband to the vice-captain',
    ({ Given, And, When, Then }) => {
      const world = makeWorld();
      let result: HeadToHead;

      Given('my captain has finished without playing and my vice-captain has 6 points', () => {
        setLive(world, 10, { minutes: 0, points: 0 });
        setLive(world, 9, { minutes: 90, points: 6 });
      });

      And('the rival captains my vice-captain', () => {
        setCaptain(world.theirs, 9, 2);
      });

      When('I compute the head-to-head', () => {
        result = compute(world);
      });

      Then('the gap is 0', () => {
        // Both sides score the vice-captain at 2x and sub the blank forward for the same defender.
        expect(result.gap).toBe(0);
      });
    }
  );

  Scenario(
    'A clean sheet swing is dropped once the team has conceded',
    ({ Given, And, When, Then }) => {
      const world = makeWorld();
      let result: HeadToHead;

      Given('I own a differential defender whose live match has seen his team concede', () => {
        placePlayer(world, 23, { type: DEF, team: TEAM_1500 });
        swapIn(world.yours, 2, 23);
        setFixtureLive(world, FIXTURE_1500, [0, 1]);
        setLive(world, 23, { minutes: 30, points: 1 });
      });

      And('I own a differential defender who is yet to play', () => {
        placePlayer(world, 24, { type: DEF, team: TEAM_1730 });
        swapIn(world.yours, 3, 24);
      });

      When('I compute the head-to-head', () => {
        result = compute(world);
      });

      Then('the live defender has no clean sheet swing', () => {
        expect(eventTypes(result, 23)).toEqual(['goal', 'assist']);
      });

      And('the defender yet to play has a clean sheet swing worth 4', () => {
        expect(eventFor(result, 24, 'clean_sheet').points).toBe(4);
      });
    }
  );

  Scenario('A forward has no clean sheet swing', ({ Given, When, Then }) => {
    const world = makeWorld();
    let result: HeadToHead;

    Given('I own a differential forward who is yet to play', () => {
      placePlayer(world, 21, { type: FWD, team: TEAM_1500 });
      swapIn(world.yours, 11, 21);
    });

    When('I compute the head-to-head', () => {
      result = compute(world);
    });

    Then('the forward has goal and assist swings only', () => {
      expect(eventTypes(result, 21)).toEqual(['goal', 'assist']);
    });
  });
});
