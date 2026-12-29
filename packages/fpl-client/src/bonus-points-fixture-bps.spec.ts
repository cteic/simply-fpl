import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type { FplBootstrapStatic, FplExplain, FplFixture, FplLiveElement } from '@simplyfpl/types';

import { predictBonusPoints } from './bonus-points';

const feature = await loadFeature('./bonus-points-fixture-bps.feature');

const EMPTY_BOOTSTRAP: FplBootstrapStatic = {
  elements: [],
  teams: [],
  events: [],
  element_types: [],
};

const FINISHED_FIXTURE = 1;
const LIVE_FIXTURE = 2;

function minutesIn(fixture: number, value: number): FplExplain {
  return { fixture, stats: [{ identifier: 'minutes', points: 2, value }] };
}

function makeElement(
  id: number,
  opts: { bps: number; bonus?: number; totalPoints?: number; explain: FplExplain[] }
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
      bonus: opts.bonus ?? 0,
      bps: opts.bps,
      total_points: opts.totalPoints ?? 2,
    },
    explain: opts.explain,
  };
}

function makeFixture(id: number, over: Partial<FplFixture> = {}): FplFixture {
  return {
    id,
    event: 19,
    started: true,
    finished: false,
    finished_provisional: false,
    kickoff_time: '2026-12-28T15:00:00Z',
    team_h: 1,
    team_a: 2,
    team_h_score: null,
    team_a_score: null,
    team_h_difficulty: 3,
    team_a_difficulty: 3,
    ...over,
  };
}

/** Finished his first match with confirmed bonus, now playing his second. */
function makeDoubleGameweekPlayer(bpsInLiveFixture: number): FplLiveElement {
  return makeElement(1, {
    bps: 40 + bpsInLiveFixture,
    bonus: 3,
    totalPoints: 10,
    explain: [
      {
        fixture: FINISHED_FIXTURE,
        stats: [
          { identifier: 'minutes', points: 2, value: 90 },
          { identifier: 'bonus', points: 3, value: 3 },
        ],
      },
      minutesIn(LIVE_FIXTURE, 30),
    ],
  });
}

function makeFixtures(liveBps: { h: [number, number][]; a: [number, number][] }): FplFixture[] {
  const toEntries = (pairs: [number, number][]) =>
    pairs.map(([element, value]) => ({ element, value }));
  return [
    makeFixture(FINISHED_FIXTURE, { finished: true, finished_provisional: true }),
    makeFixture(LIVE_FIXTURE, {
      stats: [{ identifier: 'bps', h: toEntries(liveBps.h), a: toEntries(liveBps.a) }],
    }),
  ];
}

const FULL_LIST: { h: [number, number][]; a: [number, number][] } = {
  h: [
    [1, 2],
    [2, 15],
  ],
  a: [[3, 9]],
};

function makeLivePair(): FplLiveElement[] {
  return [
    makeElement(2, { bps: 15, explain: [minutesIn(LIVE_FIXTURE, 30)] }),
    makeElement(3, { bps: 9, explain: [minutesIn(LIVE_FIXTURE, 30)] }),
  ];
}

describeFeature(feature, ({ Scenario }) => {
  Scenario(
    'A double gameweek projection ranks only the bps earned in the live fixture',
    ({ Given, When, Then, And }) => {
      let elements: FplLiveElement[];
      let fixtures: FplFixture[];
      let result: ReturnType<typeof predictBonusPoints>;

      Given(
        'a player with 40 bps and 3 confirmed bonus from a finished fixture who has 2 bps in his live second fixture',
        () => {
          elements = [makeDoubleGameweekPlayer(2)];
        }
      );

      And('two other players in the live fixture with 15 and 9 bps', () => {
        elements.push(
          makeElement(2, { bps: 15, explain: [minutesIn(LIVE_FIXTURE, 30)] }),
          makeElement(3, { bps: 9, explain: [minutesIn(LIVE_FIXTURE, 30)] })
        );
      });

      And('the live fixture carries its own bps for each player', () => {
        fixtures = makeFixtures({
          h: [
            [1, 2],
            [2, 15],
          ],
          a: [[3, 9]],
        });
      });

      When('I predict bonus points for the gameweek', () => {
        result = predictBonusPoints({ elements }, fixtures, EMPTY_BOOTSTRAP);
      });

      Then("the live fixture's bps leader gets 3 predicted bonus", () => {
        expect(result.get(2)).toEqual({ bonus: 3, provisional: true });
      });

      And('the second player in the live fixture gets 2 predicted bonus', () => {
        expect(result.get(3)).toEqual({ bonus: 2, provisional: true });
      });

      And(
        'the player from the finished fixture gets only 1 predicted bonus for the live fixture',
        () => {
          expect(result.get(1)).toEqual({ bonus: 1, provisional: true });
        }
      );
    }
  );

  Scenario(
    'A list that leaves out a double gameweek player with minutes falls back to gameweek bps',
    ({ Given, When, Then, And }) => {
      let elements: FplLiveElement[];
      let fixtures: FplFixture[];
      let result: ReturnType<typeof predictBonusPoints>;

      Given(
        'a player with 40 bps from a finished fixture who has minutes in his live second fixture',
        () => {
          elements = [makeDoubleGameweekPlayer(0)];
        }
      );

      And('one other player in the live fixture with 15 bps', () => {
        elements.push(makeElement(2, { bps: 15, explain: [minutesIn(LIVE_FIXTURE, 30)] }));
      });

      And('the live fixture lists bps for the other player only', () => {
        fixtures = makeFixtures({ h: [[2, 15]], a: [] });
      });

      When('I predict bonus points for the gameweek', () => {
        result = predictBonusPoints({ elements }, fixtures, EMPTY_BOOTSTRAP);
      });

      Then('the projection ranks on gameweek bps as before', () => {
        expect(result.get(1)).toEqual({ bonus: 3, provisional: true });
        expect(result.get(2)).toEqual({ bonus: 2, provisional: true });
      });
    }
  );

  Scenario(
    "A player with one fixture is ranked on the live feed even when the fixture's list is behind",
    ({ Given, When, Then, And }) => {
      let elements: FplLiveElement[];
      let fixtures: FplFixture[];
      let result: ReturnType<typeof predictBonusPoints>;

      Given(
        'a player with 40 bps and 3 confirmed bonus from a finished fixture who has 2 bps in his live second fixture',
        () => {
          elements = [makeDoubleGameweekPlayer(2)];
        }
      );

      And('two other players in the live fixture with 15 and 9 bps', () => {
        elements.push(...makeLivePair());
      });

      And("the live fixture's list still shows the first of them on 5 bps", () => {
        fixtures = makeFixtures({
          h: [
            [1, 2],
            [2, 5],
          ],
          a: [[3, 9]],
        });
      });

      When('I predict bonus points for the gameweek', () => {
        result = predictBonusPoints({ elements }, fixtures, EMPTY_BOOTSTRAP);
      });

      Then("the live fixture's bps leader gets 3 predicted bonus", () => {
        expect(result.get(2)).toEqual({ bonus: 3, provisional: true });
      });

      And('the second player in the live fixture gets 2 predicted bonus', () => {
        expect(result.get(3)).toEqual({ bonus: 2, provisional: true });
      });
    }
  );

  Scenario(
    'A one-fixture player on 0 bps who is left out does not discard the list',
    ({ Given, When, Then, And }) => {
      let elements: FplLiveElement[];
      let fixtures: FplFixture[];
      let result: ReturnType<typeof predictBonusPoints>;

      Given(
        'a player with 40 bps and 3 confirmed bonus from a finished fixture who has 2 bps in his live second fixture',
        () => {
          elements = [makeDoubleGameweekPlayer(2)];
        }
      );

      And('two other players in the live fixture with 15 and 9 bps', () => {
        elements.push(...makeLivePair());
      });

      And('a fourth player with minutes and 0 bps whom the list leaves out', () => {
        elements.push(makeElement(4, { bps: 0, explain: [minutesIn(LIVE_FIXTURE, 30)] }));
        fixtures = makeFixtures(FULL_LIST);
      });

      When('I predict bonus points for the gameweek', () => {
        result = predictBonusPoints({ elements }, fixtures, EMPTY_BOOTSTRAP);
      });

      Then("the live fixture's bps leader gets 3 predicted bonus", () => {
        expect(result.get(2)).toEqual({ bonus: 3, provisional: true });
      });

      And(
        'the player from the finished fixture gets only 1 predicted bonus for the live fixture',
        () => {
          expect(result.get(1)).toEqual({ bonus: 1, provisional: true });
        }
      );
    }
  );

  Scenario(
    'A fixture with an empty bps list falls back to gameweek bps',
    ({ Given, When, Then }) => {
      let elements: FplLiveElement[];
      let fixtures: FplFixture[];
      let result: ReturnType<typeof predictBonusPoints>;

      Given('an in-play fixture with bps values 30, 20, 10 whose own bps list is empty', () => {
        elements = [30, 20, 10].map((bps, index) =>
          makeElement(index + 1, { bps, explain: [minutesIn(LIVE_FIXTURE, 30)] })
        );
        fixtures = [makeFixture(LIVE_FIXTURE, { stats: [{ identifier: 'bps', h: [], a: [] }] })];
      });

      When('I predict bonus points for the fixture', () => {
        result = predictBonusPoints({ elements }, fixtures, EMPTY_BOOTSTRAP);
      });

      Then('the bonus points are 3, 2 and 1', () => {
        expect([1, 2, 3].map((id) => result.get(id)?.bonus)).toEqual([3, 2, 1]);
      });
    }
  );
});
