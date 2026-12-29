import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type { FplEntryGameweekPicks, FplFixture, FplLiveGameweek } from '@simplyfpl/types';

import { applyAutosubs } from './autosubs';
import {
  buildGameweekState,
  projectMultipliers,
  projectPostSubsPicks,
} from './head-to-head-projection';
import {
  bootstrapFor,
  DID_NOT_PLAY,
  feed,
  FIRST_SUB,
  FIVE_FOUR_ONE,
  fixture,
  FOUR_FOUR_TWO,
  GW,
  HOME_TEAM,
  LATE_TEAM,
  multiplierOf,
  positionOf,
  SECOND_MID,
  SECOND_SUB,
  squad,
  STARTER_MID,
  THIRD_SUB,
  THREE_FIVE_TWO,
} from './test/matchday-fixtures';

const feature = await loadFeature('./matchday-synthetic-autosubs.feature');

describeFeature(feature, ({ Scenario }) => {
  Scenario(
    'The first substitute in bench order comes on before the second',
    ({ Given, And, When, Then }) => {
      let live: FplLiveGameweek;
      let result: FplEntryGameweekPicks;

      Given('a starting midfielder who did not play', () => {
        live = feed({ [STARTER_MID]: DID_NOT_PLAY });
      });

      And('a bench defender and a bench midfielder who both played', () => {
        expect(live.elements.find((e) => e.id === FIRST_SUB)?.stats.minutes).toBe(90);
        expect(live.elements.find((e) => e.id === SECOND_SUB)?.stats.minutes).toBe(90);
      });

      When('I apply autosubs', () => {
        result = applyAutosubs(squad(), live, bootstrapFor());
      });

      Then('the bench defender takes the place in the starting XI', () => {
        expect(positionOf(result, FIRST_SUB)).toBe(STARTER_MID);
        expect(multiplierOf(result, FIRST_SUB)).toBe(1);
        expect(positionOf(result, STARTER_MID)).toBe(FIRST_SUB);
        expect(multiplierOf(result, STARTER_MID)).toBe(0);
      });

      And('the bench midfielder stays on the bench', () => {
        expect(positionOf(result, SECOND_SUB)).toBe(SECOND_SUB);
        expect(multiplierOf(result, SECOND_SUB)).toBe(0);
      });
    }
  );

  Scenario(
    'Two absent starters are replaced in bench order and each substitute is used once',
    ({ Given, And, When, Then }) => {
      let live: FplLiveGameweek;
      let result: FplEntryGameweekPicks;

      Given('two starting midfielders who did not play', () => {
        live = feed({ [STARTER_MID]: DID_NOT_PLAY, [SECOND_MID]: DID_NOT_PLAY });
      });

      And('three outfield substitutes who all played', () => {
        for (const id of [FIRST_SUB, SECOND_SUB, THIRD_SUB]) {
          expect(live.elements.find((e) => e.id === id)?.stats.minutes).toBe(90);
        }
      });

      When('I apply autosubs', () => {
        result = applyAutosubs(squad(), live, bootstrapFor());
      });

      Then('the first two outfield substitutes come on in bench order', () => {
        expect(positionOf(result, FIRST_SUB)).toBe(STARTER_MID);
        expect(positionOf(result, SECOND_SUB)).toBe(SECOND_MID);
        const starters = result.picks.filter((p) => p.position <= 11);
        expect(starters).toHaveLength(11);
        expect(new Set(starters.map((p) => p.element)).size).toBe(11);
      });

      And('the third outfield substitute stays on the bench', () => {
        expect(positionOf(result, THIRD_SUB)).toBe(THIRD_SUB);
        expect(multiplierOf(result, THIRD_SUB)).toBe(0);
      });
    }
  );

  Scenario(
    'A substitute who would break the formation is passed over for the next one',
    ({ Given, And, When, Then }) => {
      const absentDefender = 2;
      let live: FplLiveGameweek;
      let result: FplEntryGameweekPicks;

      Given('a 3-5-2 whose starting defender did not play', () => {
        live = feed({ [absentDefender]: DID_NOT_PLAY });
      });

      And('a bench forward ahead of a bench defender who both played', () => {
        expect(THREE_FIVE_TWO[FIRST_SUB - 1]).toBe(4);
        expect(THREE_FIVE_TWO[SECOND_SUB - 1]).toBe(2);
      });

      When('I apply autosubs', () => {
        result = applyAutosubs(squad(), live, bootstrapFor(THREE_FIVE_TWO));
      });

      Then('the bench defender comes on for the absent defender', () => {
        expect(positionOf(result, SECOND_SUB)).toBe(absentDefender);
        expect(multiplierOf(result, SECOND_SUB)).toBe(1);
      });

      And('the bench forward stays on the bench', () => {
        expect(positionOf(result, FIRST_SUB)).toBe(FIRST_SUB);
        expect(multiplierOf(result, FIRST_SUB)).toBe(0);
      });
    }
  );

  Scenario('A lone forward is replaced only by a forward', ({ Given, And, When, Then }) => {
    const loneForward = 11;
    let live: FplLiveGameweek;
    let result: FplEntryGameweekPicks;

    Given('a 5-4-1 whose only forward did not play', () => {
      live = feed({ [loneForward]: DID_NOT_PLAY });
    });

    And('a bench defender and a bench midfielder ahead of a bench forward who all played', () => {
      expect(FIVE_FOUR_ONE.slice(12)).toEqual([2, 3, 4]);
    });

    When('I apply autosubs', () => {
      result = applyAutosubs(squad(), live, bootstrapFor(FIVE_FOUR_ONE));
    });

    Then('the bench forward comes on for the absent forward', () => {
      expect(positionOf(result, THIRD_SUB)).toBe(loneForward);
      expect(multiplierOf(result, THIRD_SUB)).toBe(1);
    });

    And('the other two substitutes stay on the bench', () => {
      expect(positionOf(result, FIRST_SUB)).toBe(FIRST_SUB);
      expect(positionOf(result, SECOND_SUB)).toBe(SECOND_SUB);
    });
  });

  Scenario(
    'A double-gameweek starter who missed both matches is substituted',
    ({ Given, And, When, Then }) => {
      const bootstrap = bootstrapFor(FOUR_FOUR_TWO, [STARTER_MID]);
      let fixtures: FplFixture[];
      let live: FplLiveGameweek;
      let result: FplEntryGameweekPicks;

      Given('a starting midfielder on 0 minutes whose two matches have both finished', () => {
        fixtures = [
          fixture(1, [HOME_TEAM, 3], 'finished'),
          fixture(2, [LATE_TEAM, 4], 'finished'),
          fixture(3, [5, LATE_TEAM], 'finished'),
        ];
        live = feed({ [STARTER_MID]: DID_NOT_PLAY });
      });

      And('a first substitute who played', () => {
        expect(live.elements.find((e) => e.id === FIRST_SUB)?.stats.minutes).toBe(90);
      });

      When('the post-subs picks are projected', () => {
        result = projectPostSubsPicks({ picks: squad(), liveGw: live, bootstrap, fixtures });
      });

      Then('the first substitute replaces the starting midfielder', () => {
        expect(positionOf(result, FIRST_SUB)).toBe(STARTER_MID);
        expect(positionOf(result, STARTER_MID)).toBe(FIRST_SUB);
      });
    }
  );

  Scenario(
    'A double-gameweek substitute who played his first match is a valid replacement',
    ({ Given, And, When, Then }) => {
      const bootstrap = bootstrapFor(FOUR_FOUR_TWO, [FIRST_SUB]);
      let fixtures: FplFixture[];
      let live: FplLiveGameweek;
      let result: FplEntryGameweekPicks;

      Given('a starting midfielder on 0 minutes whose match has finished', () => {
        live = feed({ [STARTER_MID]: DID_NOT_PLAY });
      });

      And(
        'a first substitute who played his first match and has a second still to kick off',
        () => {
          fixtures = [
            fixture(1, [HOME_TEAM, 3], 'finished'),
            fixture(2, [LATE_TEAM, 4], 'finished'),
            fixture(3, [5, LATE_TEAM], 'upcoming'),
          ];
        }
      );

      When('the post-subs picks are projected', () => {
        result = projectPostSubsPicks({ picks: squad(), liveGw: live, bootstrap, fixtures });
      });

      Then('the first substitute replaces the starting midfielder', () => {
        expect(positionOf(result, FIRST_SUB)).toBe(STARTER_MID);
      });

      And('the first substitute counts once', () => {
        const state = buildGameweekState({ bootstrap, liveGw: live, fixtures, gameweek: GW });
        const multipliers = projectMultipliers(squad(), bootstrap, state);
        expect(multipliers.get(FIRST_SUB)).toBe(1);
        expect(multipliers.get(STARTER_MID)).toBe(0);
      });
    }
  );

  Scenario(
    'A substitute who has not played yet keeps his place in the queue',
    ({ Given, And, When, Then }) => {
      const bootstrap = bootstrapFor(FOUR_FOUR_TWO, [FIRST_SUB]);
      let fixtures: FplFixture[];
      let live: FplLiveGameweek;
      let result: FplEntryGameweekPicks;

      Given('a starting midfielder on 0 minutes whose match has finished', () => {
        live = feed({ [STARTER_MID]: DID_NOT_PLAY, [FIRST_SUB]: DID_NOT_PLAY });
      });

      And('a first substitute whose match has not kicked off', () => {
        fixtures = [fixture(1, [HOME_TEAM, 3], 'finished'), fixture(2, [LATE_TEAM, 4], 'upcoming')];
      });

      And('a second substitute who played', () => {
        expect(live.elements.find((e) => e.id === SECOND_SUB)?.stats.minutes).toBe(90);
      });

      When('the post-subs picks are projected', () => {
        result = projectPostSubsPicks({ picks: squad(), liveGw: live, bootstrap, fixtures });
      });

      Then('the first substitute replaces the starting midfielder', () => {
        expect(positionOf(result, FIRST_SUB)).toBe(STARTER_MID);
      });

      And('the second substitute stays on the bench', () => {
        expect(positionOf(result, SECOND_SUB)).toBe(SECOND_SUB);
      });
    }
  );

  Scenario(
    'A substitute whose match ends without him gives way to the next one',
    ({ Given, And, When, Then }) => {
      const bootstrap = bootstrapFor(FOUR_FOUR_TWO, [FIRST_SUB]);
      let fixtures: FplFixture[];
      let live: FplLiveGameweek;
      let result: FplEntryGameweekPicks;

      Given('a starting midfielder on 0 minutes whose match has finished', () => {
        live = feed({ [STARTER_MID]: DID_NOT_PLAY, [FIRST_SUB]: DID_NOT_PLAY });
      });

      And('a first substitute on 0 minutes whose match has finished', () => {
        fixtures = [fixture(1, [HOME_TEAM, 3], 'finished'), fixture(2, [LATE_TEAM, 4], 'finished')];
      });

      And('a second substitute who played', () => {
        expect(live.elements.find((e) => e.id === SECOND_SUB)?.stats.minutes).toBe(90);
      });

      When('the post-subs picks are projected', () => {
        result = projectPostSubsPicks({ picks: squad(), liveGw: live, bootstrap, fixtures });
      });

      Then('the second substitute replaces the starting midfielder', () => {
        expect(positionOf(result, SECOND_SUB)).toBe(STARTER_MID);
      });

      And('the first substitute stays on the bench', () => {
        expect(positionOf(result, FIRST_SUB)).toBe(FIRST_SUB);
      });
    }
  );
});
