import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type {
  FplEntryGameweekPicks,
  FplExplain,
  FplFixture,
  FplLiveGameweek,
} from '@simplyfpl/types';

import { applyAutosubs } from './autosubs';
import { predictBonusPoints } from './bonus-points';
import type { BonusPrediction } from './bonus-points';
import { projectPostSubsPicks } from './head-to-head-projection';
import { calculateLivePoints } from './live-rank';
import {
  BENCH_BOOST,
  bonusValues,
  bootstrapFor,
  CAPTAIN,
  DID_NOT_PLAY,
  element,
  feed,
  FIRST_SUB,
  fixture,
  FOUR_FOUR_TWO,
  HOME_TEAM,
  LATE_TEAM,
  minutesExplain,
  multiplierOf,
  positionOf,
  predictFromBps,
  SQUAD,
  squad,
  STARTER_MID,
  THIRD_SUB,
  TRIPLE_CAPTAIN,
  VICE,
} from './test/matchday-fixtures';
import type { MatchState, Stats } from './test/matchday-fixtures';

const feature = await loadFeature('./matchday-synthetic-scoring.feature');

describeFeature(feature, ({ Scenario }) => {
  Scenario(
    'A transfer hit larger than the gross score leaves a negative net score',
    ({ Given, And, When, Then }) => {
      let live: FplLiveGameweek;
      let picks: FplEntryGameweekPicks;
      let total: number;

      Given('a squad whose only scorer is a captain on 3 points', () => {
        const blanks: Record<number, Partial<Stats>> = {};
        for (const id of SQUAD) blanks[id] = { total_points: 0 };
        live = feed({ ...blanks, [CAPTAIN]: { total_points: 3 } });
      });

      And('an 8-point transfer hit', () => {
        picks = squad({ hit: 8 });
      });

      When('I calculate live points', () => {
        total = calculateLivePoints(picks, live);
      });

      Then('the net total is -2', () => {
        expect(total).toBe(-2);
      });
    }
  );

  Scenario("A captain's negative score is doubled", ({ Given, When, Then }) => {
    let live: FplLiveGameweek;
    let total: number;

    Given('a squad of 2-point starters whose captain is on -1 after a red card', () => {
      live = feed({ [CAPTAIN]: { minutes: 12, red_cards: 1, total_points: -1 } });
    });

    When('I calculate live points', () => {
      total = calculateLivePoints(squad(), live);
    });

    Then('the net total is 18', () => {
      expect(total).toBe(18);
    });
  });

  Scenario('Bench points count only with Bench Boost', ({ Given, When, Then, And }) => {
    let live: FplLiveGameweek;
    let plain: number;
    let boosted: number;

    Given('a squad of 2-point players whose last substitute has 12 points', () => {
      live = feed({ [THIRD_SUB]: { goals_scored: 2, total_points: 12 } });
    });

    When('I calculate live points with and without Bench Boost', () => {
      plain = calculateLivePoints(squad(), live);
      boosted = calculateLivePoints(squad({ chip: BENCH_BOOST }), live);
    });

    Then('the total without the chip is 24', () => {
      expect(plain).toBe(24);
    });

    And('the total with Bench Boost is 42', () => {
      expect(boosted).toBe(42);
    });
  });

  Scenario('A starter missing from the live feed adds nothing', ({ Given, When, Then }) => {
    let live: FplLiveGameweek;
    let total: number;

    Given(
      'a squad of 2-point players where one starting midfielder is absent from the feed',
      () => {
        live = feed(
          {},
          SQUAD.filter((id) => id !== STARTER_MID)
        );
      }
    );

    When('I calculate live points', () => {
      total = calculateLivePoints(squad(), live);
    });

    Then('the net total is 22', () => {
      expect(total).toBe(22);
    });
  });

  Scenario('A captain who plays and blanks keeps the armband', ({ Given, And, When, Then }) => {
    const overrides: Record<number, Partial<Stats>> = {};
    let result: FplEntryGameweekPicks;
    let total: number;

    Given('a captain who played 90 minutes for 1 point', () => {
      overrides[CAPTAIN] = { yellow_cards: 1, total_points: 1 };
    });

    And('a vice-captain on 6 points', () => {
      overrides[VICE] = { total_points: 6 };
    });

    When('I apply autosubs and calculate live points', () => {
      const live = feed(overrides);
      result = applyAutosubs(squad(), live, bootstrapFor());
      total = calculateLivePoints(result, live);
    });

    Then('the captain still counts double', () => {
      expect(multiplierOf(result, CAPTAIN)).toBe(2);
    });

    And('the vice-captain counts once', () => {
      expect(multiplierOf(result, VICE)).toBe(1);
    });

    And('the net total is 26', () => {
      expect(total).toBe(26);
    });
  });

  Scenario(
    'Triple Captain passes to the vice-captain when the captain does not play',
    ({ Given, And, When, Then }) => {
      const overrides: Record<number, Partial<Stats>> = {};
      let result: FplEntryGameweekPicks;
      let total: number;

      Given('a Triple Captain who did not play', () => {
        overrides[CAPTAIN] = DID_NOT_PLAY;
      });

      And('a vice-captain on 6 points', () => {
        overrides[VICE] = { total_points: 6 };
      });

      When('I apply autosubs and calculate live points', () => {
        const live = feed(overrides);
        result = applyAutosubs(squad({ chip: TRIPLE_CAPTAIN }), live, bootstrapFor());
        total = calculateLivePoints(result, live);
      });

      Then('the vice-captain counts three times', () => {
        expect(multiplierOf(result, VICE)).toBe(3);
      });

      And('the substitute for the captain counts once', () => {
        expect(positionOf(result, FIRST_SUB)).toBe(CAPTAIN);
        expect(multiplierOf(result, FIRST_SUB)).toBe(1);
        expect(multiplierOf(result, CAPTAIN)).toBe(0);
      });

      And('the net total is 38', () => {
        expect(total).toBe(38);
      });
    }
  );

  Scenario(
    'Triple Captain is lost when captain and vice-captain both miss out',
    ({ Given, When, Then, And }) => {
      let live: FplLiveGameweek;
      let result: FplEntryGameweekPicks;
      let total: number;

      Given('a Triple Captain and a vice-captain who both did not play', () => {
        live = feed({ [CAPTAIN]: DID_NOT_PLAY, [VICE]: DID_NOT_PLAY });
      });

      When('I apply autosubs and calculate live points', () => {
        result = applyAutosubs(squad({ chip: TRIPLE_CAPTAIN }), live, bootstrapFor());
        total = calculateLivePoints(result, live);
      });

      Then('no starter counts more than once', () => {
        const starters = result.picks.filter((p) => p.position <= 11);
        expect(starters.every((p) => p.multiplier === 1)).toBe(true);
      });

      And('the net total is 22', () => {
        expect(total).toBe(22);
      });
    }
  );

  Scenario(
    'A captain whose match has not kicked off keeps the armband',
    ({ Given, And, When, Then }) => {
      const bootstrap = bootstrapFor(FOUR_FOUR_TWO, [CAPTAIN]);
      let fixtures: FplFixture[];
      let live: FplLiveGameweek;
      let result: FplEntryGameweekPicks;

      Given('a captain on 0 minutes whose match has not kicked off', () => {
        fixtures = [fixture(1, [HOME_TEAM, 3], 'finished'), fixture(2, [LATE_TEAM, 4], 'upcoming')];
        live = feed({ [CAPTAIN]: DID_NOT_PLAY });
      });

      And('a vice-captain who played', () => {
        expect(live.elements.find((e) => e.id === VICE)?.stats.minutes).toBe(90);
      });

      When('the post-subs picks are projected', () => {
        result = projectPostSubsPicks({ picks: squad(), liveGw: live, bootstrap, fixtures });
      });

      Then('the captain still counts double', () => {
        expect(positionOf(result, CAPTAIN)).toBe(CAPTAIN);
        expect(multiplierOf(result, CAPTAIN)).toBe(2);
      });

      And('the vice-captain counts once', () => {
        expect(multiplierOf(result, VICE)).toBe(1);
      });
    }
  );

  Scenario(
    'A vice-captain yet to play takes the armband from a captain who missed out',
    ({ Given, And, When, Then }) => {
      const bootstrap = bootstrapFor(FOUR_FOUR_TWO, [VICE]);
      let fixtures: FplFixture[];
      let live: FplLiveGameweek;
      let result: FplEntryGameweekPicks;

      Given('a captain on 0 minutes whose match has finished', () => {
        live = feed({ [CAPTAIN]: DID_NOT_PLAY, [VICE]: DID_NOT_PLAY });
      });

      And('a vice-captain whose match has not kicked off', () => {
        fixtures = [fixture(1, [HOME_TEAM, 3], 'finished'), fixture(2, [LATE_TEAM, 4], 'upcoming')];
      });

      When('the post-subs picks are projected', () => {
        result = projectPostSubsPicks({ picks: squad(), liveGw: live, bootstrap, fixtures });
      });

      Then('the vice-captain counts double', () => {
        expect(positionOf(result, VICE)).toBe(VICE);
        expect(multiplierOf(result, VICE)).toBe(2);
      });

      And('the captain is on the bench', () => {
        expect(positionOf(result, CAPTAIN)).toBeGreaterThan(11);
        expect(multiplierOf(result, CAPTAIN)).toBe(0);
      });
    }
  );

  Scenario(
    'A three-way tie for first gives all three players three bonus points',
    ({ Given, When, Then }) => {
      let bps: number[];
      let result: Map<number, BonusPrediction>;

      Given('an in-play fixture with bps values 30, 30, 30 and 20', () => {
        bps = [30, 30, 30, 20];
      });

      When('I predict bonus points for the fixture', () => {
        result = predictFromBps(bps);
      });

      Then('the bonus points are 3, 3, 3 and 0', () => {
        expect(bonusValues(result, [1, 2, 3, 4])).toEqual([3, 3, 3, 0]);
      });
    }
  );

  Scenario('Ties for first and for third are both shared', ({ Given, When, Then }) => {
    let bps: number[];
    let result: Map<number, BonusPrediction>;

    Given('an in-play fixture with bps values 40, 40, 35 and 35', () => {
      bps = [40, 40, 35, 35];
    });

    When('I predict bonus points for the fixture', () => {
      result = predictFromBps(bps);
    });

    Then('the bonus points are 3, 3, 1 and 1', () => {
      expect(bonusValues(result, [1, 2, 3, 4])).toEqual([3, 3, 1, 1]);
    });
  });

  Scenario(
    'Bonus revised downward is followed from projection to settlement',
    ({ Given, And, When, Then }) => {
      const bootstrap = bootstrapFor();
      const teams: [number, number] = [HOME_TEAM, LATE_TEAM];
      const totals: number[] = [];
      let picks: FplEntryGameweekPicks;

      function totalFor(state: MatchState, stats: Partial<Stats>, explain: FplExplain[]): number {
        const live: FplLiveGameweek = {
          elements: SQUAD.map((id) =>
            id === CAPTAIN ? element(id, { bps: 30, ...stats }, explain) : element(id)
          ),
        };
        const bonus = predictBonusPoints(live, [fixture(1, teams, state)], bootstrap);
        return calculateLivePoints(picks, live, bonus);
      }

      Given('a captain on 6 points who leads his fixture on bps', () => {});

      And('a 4-point transfer hit', () => {
        picks = squad({ hit: 4 });
      });

      When('the fixture is in play, then provisionally finished with 3 bonus', () => {
        totals.push(totalFor('in-play', { minutes: 60, total_points: 6 }, minutesExplain(1, 60)));
        totals.push(totalFor('provisional', { total_points: 6, bonus: 3 }, minutesExplain(1, 90)));
      });

      And('the provisional bonus is corrected to 1 before the fixture settles on it', () => {
        totals.push(totalFor('provisional', { total_points: 6, bonus: 1 }, minutesExplain(1, 90)));
        totals.push(totalFor('finished', { total_points: 7, bonus: 1 }, minutesExplain(1, 90, 1)));
      });

      Then('the net totals are 34, 34, 30 and 30', () => {
        expect(totals).toEqual([34, 34, 30, 30]);
      });
    }
  );

  Scenario(
    'Settled bonus removed by a later correction comes off the total',
    ({ Given, When, Then, And }) => {
      const bootstrap = bootstrapFor();
      const fixtures = [fixture(1, [HOME_TEAM, LATE_TEAM], 'finished')];
      const confirmed: (BonusPrediction | undefined)[] = [];
      const totals: number[] = [];

      function settle(totalPoints: number, bonus: number): void {
        const live: FplLiveGameweek = {
          elements: SQUAD.map((id) =>
            id === CAPTAIN
              ? element(id, { total_points: totalPoints, bonus }, minutesExplain(1, 90, bonus))
              : element(id)
          ),
        };
        const map = predictBonusPoints(live, fixtures, bootstrap);
        confirmed.push(map.get(CAPTAIN));
        totals.push(calculateLivePoints(squad(), live, map));
      }

      Given('a captain whose finished fixture settled on 9 points including 3 bonus', () => {
        settle(9, 3);
      });

      When('a correction removes the bonus and the feed drops to 6 points', () => {
        settle(6, 0);
      });

      Then('the bonus is confirmed at 3 and then at 0', () => {
        expect(confirmed).toEqual([
          { bonus: 3, provisional: false },
          { bonus: 0, provisional: false },
        ]);
      });

      And('the net totals are 38 and 32', () => {
        expect(totals).toEqual([38, 32]);
      });
    }
  );
});
