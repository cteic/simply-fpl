import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type { LiveLogEntry } from '@simplyfpl/types';
import type { GameweekLogItem } from '@simplyfpl/ui';

import { gameweekLogItems } from './live-rank-copy';

const feature = await loadFeature('./match-day-log.feature');

function seenAt(hours: number, minutes: number): number {
  // Local time, because the row formats the time in the reader's own zone.
  return new Date(2026, 11, 13, hours, minutes).getTime();
}

describeFeature(feature, ({ Scenario }) => {
  Scenario(
    "A captain's goal shows its time, label and doubled points",
    ({ Given, When, Then, And }) => {
      let log: LiveLogEntry[] = [];
      let row: GameweekLogItem | undefined;
      Given('the captain scored and it was seen at 14:05', () => {
        log = [
          {
            event: {
              id: 'palmer:goal',
              kind: 'goal',
              elementId: 1,
              playerName: 'Palmer',
              isCaptain: true,
              onBench: false,
              pointsDelta: 10,
            },
            detectedAt: seenAt(14, 5),
          },
        ];
      });
      When('the log rows are built in English', () => {
        row = gameweekLogItems(log, 'en')[0];
      });
      Then('the row reads 14:05, Goal, Palmer, your captain, +10', () => {
        expect(row).toMatchObject({
          time: '14:05',
          kind: 'Goal',
          title: 'Palmer',
          detail: 'your captain',
          points: '+10',
        });
      });
      And('the row is marked positive', () => {
        expect(row?.tone).toBe('positive');
      });
    }
  );

  Scenario('A lost clean sheet shows as a loss', ({ Given, When, Then, And }) => {
    let log: LiveLogEntry[] = [];
    let row: GameweekLogItem | undefined;
    Given('a defender lost a clean sheet seen at 16:20', () => {
      log = [
        {
          event: {
            id: 'gabriel:clean_sheet_lost',
            kind: 'clean_sheet_lost',
            elementId: 2,
            playerName: 'Gabriel',
            isCaptain: false,
            onBench: false,
            pointsDelta: -1,
          },
          detectedAt: seenAt(16, 20),
        },
      ];
    });
    When('the log rows are built in English', () => {
      row = gameweekLogItems(log, 'en')[0];
    });
    Then('the row shows the points as −1', () => {
      expect(row?.points).toBe('−1');
    });
    And('the row is marked negative', () => {
      expect(row?.tone).toBe('negative');
    });
  });
});
