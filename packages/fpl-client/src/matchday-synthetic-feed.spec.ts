import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type { FplEntryGameweekPicks, FplLiveGameweek, LiveSquadEvent } from '@simplyfpl/types';

import { diffLiveSquadEvents } from './live-events';
import { buildLiveLeagueTable, estimateLiveRank } from './live-rank';
import { bootstrapFor, feed, squad, STARTER_MID } from './test/matchday-fixtures';
import type { Stats } from './test/matchday-fixtures';

const feature = await loadFeature('./matchday-synthetic-feed.feature');

describeFeature(feature, ({ Scenario }) => {
  Scenario(
    'A reassigned goal swaps two managers and the reversal swaps them back',
    ({ Given, When, And, Then }) => {
      const firstForward = 110;
      const secondForward = 210;
      const tables: ReturnType<typeof buildLiveLeagueTable>[] = [];

      function eleven(base: number): FplEntryGameweekPicks {
        const picks = squad({ captain: 1, vice: 2 });
        return {
          ...picks,
          picks: picks.picks
            .filter((p) => p.position <= 11)
            .map((p) => ({ ...p, element: base + p.position - 1 })),
        };
      }

      const entries = [
        {
          entryId: 1,
          entryName: 'Alias A XI',
          playerName: 'Manager A',
          previousRank: 2,
          picks: eleven(100),
        },
        {
          entryId: 2,
          entryName: 'Alias B XI',
          playerName: 'Manager B',
          previousRank: 1,
          picks: eleven(200),
        },
      ];

      function tableWithGoalFor(scorer: number): ReturnType<typeof buildLiveLeagueTable> {
        const ids = entries.flatMap((entry) => entry.picks.picks.map((p) => p.element));
        const live = feed({ [scorer]: { goals_scored: 1, total_points: 6 } }, ids);
        return buildLiveLeagueTable(entries, live, bootstrapFor());
      }

      Given('two managers, one owning each of two forwards in the same match', () => {
        expect(entries[0]?.picks.picks.some((p) => p.element === firstForward)).toBe(true);
        expect(entries[1]?.picks.picks.some((p) => p.element === secondForward)).toBe(true);
      });

      When('a goal is credited to the first forward', () => {
        tables.push(tableWithGoalFor(firstForward));
      });

      And('the goal is reassigned to the second forward', () => {
        tables.push(tableWithGoalFor(secondForward));
      });

      And('the reassignment is reversed', () => {
        tables.push(tableWithGoalFor(firstForward));
      });

      Then('the first manager leads, then the second, then the first again', () => {
        expect(tables.map((table) => table[0]?.entryId)).toEqual([1, 2, 1]);
        expect(tables.map((table) => table.map((row) => row.livePoints))).toEqual([
          [28, 24],
          [28, 24],
          [28, 24],
        ]);
        expect(tables.map((table) => table.map((row) => row.rankMovement))).toEqual([
          [1, -1],
          [0, 0],
          [1, -1],
        ]);
      });

      And('the final table is identical to the table before the reassignment', () => {
        expect(tables[2]).toEqual(tables[0]);
      });
    }
  );

  Scenario(
    'Points removed by a correction put the estimated rank back where it was',
    ({ Given, When, Then }) => {
      const ranks: number[] = [];

      Given('a manager ranked 100000 who is level with the average on 50 points', () => {
        ranks.push(estimateLiveRank(100_000, 50, 50).liveRank);
      });

      When('a 6-point return is added and then removed', () => {
        ranks.push(estimateLiveRank(100_000, 56, 50).liveRank);
        ranks.push(estimateLiveRank(100_000, 50, 50).liveRank);
      });

      Then('the estimated rank improves and then returns to 100000', () => {
        expect(ranks).toEqual([100_000, 95_800, 100_000]);
      });
    }
  );

  Scenario(
    'A paused feed that repeats the same snapshot reports nothing',
    ({ Given, When, Then }) => {
      const scored: Partial<Stats> = { goals_scored: 1, total_points: 7 };
      let events: LiveSquadEvent[];

      Given('a starter who has already scored', () => {
        events = [];
      });

      When('the same snapshot arrives again', () => {
        events = diffLiveSquadEvents({
          previous: feed({ [STARTER_MID]: scored }),
          next: feed({ [STARTER_MID]: scored }),
          picks: squad(),
          bootstrap: bootstrapFor(),
        });
      });

      Then('there are no events', () => {
        expect(events).toEqual([]);
      });
    }
  );

  Scenario(
    'A feed that resumes after a pause reports everything missed, once',
    ({ Given, When, Then, And }) => {
      let previous: FplLiveGameweek;
      let events: LiveSquadEvent[];

      Given('a starter on 2 points before the feed paused', () => {
        previous = feed();
      });

      When('the feed resumes with two goals and an assist for 15 points', () => {
        events = diffLiveSquadEvents({
          previous,
          next: feed({ [STARTER_MID]: { goals_scored: 2, assists: 1, total_points: 15 } }),
          picks: squad(),
          bootstrap: bootstrapFor(),
        });
      });

      Then('two goal events and one assist event are reported', () => {
        expect(events.map((e) => e.kind).sort()).toEqual(['assist', 'goal', 'goal']);
        expect(new Set(events.map((e) => e.id)).size).toBe(3);
        expect(events.every((e) => e.elementId === STARTER_MID)).toBe(true);
      });

      And('the points gained across them add up to 13', () => {
        expect(events.reduce((sum, e) => sum + e.pointsDelta, 0)).toBe(13);
      });
    }
  );

  Scenario(
    'An older snapshot arriving late does not create a second goal',
    ({ Given, When, Then, And }) => {
      const picks = squad();
      const bootstrap = bootstrapFor();
      const older = feed();
      const newer = feed({ [STARTER_MID]: { goals_scored: 1, total_points: 7 } });
      let firstReport: LiveSquadEvent[];
      let fromOlder: LiveSquadEvent[];
      let replayed: LiveSquadEvent[];

      Given('a goal by a starter that has already been reported', () => {
        firstReport = diffLiveSquadEvents({ previous: older, next: newer, picks, bootstrap });
        expect(firstReport.map((e) => e.kind)).toEqual(['goal']);
      });

      When('an older snapshot arrives and the newer one is then replayed', () => {
        fromOlder = diffLiveSquadEvents({ previous: newer, next: older, picks, bootstrap });
        replayed = diffLiveSquadEvents({ previous: older, next: newer, picks, bootstrap });
      });

      Then('the older snapshot produces no events', () => {
        expect(fromOlder).toEqual([]);
      });

      And('the replayed goal carries the same id as the first report', () => {
        expect(replayed.map((e) => e.id)).toEqual(firstReport.map((e) => e.id));
      });
    }
  );
});
