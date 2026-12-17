import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type { LiveLogEntry, LiveSquadEvent, LiveSquadEventKind } from '@simplyfpl/types';

import { appendToGameweekLog, GAMEWEEK_LOG_MAX } from './gameweek-log';

const feature = await loadFeature('./gameweek-log.feature');

const AT_13_40 = Date.UTC(2026, 11, 13, 13, 40);
const AT_13_41 = Date.UTC(2026, 11, 13, 13, 41);
const AT_14_05 = Date.UTC(2026, 11, 13, 14, 5);

function event(id: string, kind: LiveSquadEventKind = 'goal'): LiveSquadEvent {
  return {
    id,
    kind,
    elementId: 1,
    playerName: 'Palmer',
    isCaptain: false,
    onBench: false,
    pointsDelta: 5,
  };
}

function ids(log: LiveLogEntry[]): string[] {
  return log.map((entry) => entry.event.id);
}

describeFeature(feature, ({ Scenario }) => {
  Scenario('The newest event goes to the top', ({ Given, When, Then, And }) => {
    let log: LiveLogEntry[] = [];
    Given('a log with a goal seen at 13:40', () => {
      log = appendToGameweekLog([], [event('goal')], AT_13_40);
    });
    When('an assist is detected at 14:05', () => {
      log = appendToGameweekLog(log, [event('assist', 'assist')], AT_14_05);
    });
    Then('the assist is first and the goal is second', () => {
      expect(ids(log)).toEqual(['assist', 'goal']);
    });
    And('the assist is stamped 14:05', () => {
      expect(log[0]?.detectedAt).toBe(AT_14_05);
    });
  });

  Scenario('Events from one refresh keep their order', ({ Given, When, Then }) => {
    let log: LiveLogEntry[] = [];
    Given('an empty log', () => {
      log = [];
    });
    When('a goal and a bonus are detected together', () => {
      log = appendToGameweekLog(log, [event('goal'), event('bonus', 'bonus')], AT_13_40);
    });
    Then('the goal is first and the bonus is second', () => {
      expect(ids(log)).toEqual(['goal', 'bonus']);
    });
  });

  Scenario('An event already in the log is not added twice', ({ Given, When, Then, And }) => {
    let before: LiveLogEntry[] = [];
    let after: LiveLogEntry[] = [];
    Given('a log with a goal seen at 13:40', () => {
      before = appendToGameweekLog([], [event('goal')], AT_13_40);
    });
    When('the same goal is detected again at 13:41', () => {
      after = appendToGameweekLog(before, [event('goal')], AT_13_41);
    });
    Then('the log is unchanged', () => {
      expect(after).toBe(before);
    });
    And('the goal keeps its 13:40 stamp', () => {
      expect(after[0]?.detectedAt).toBe(AT_13_40);
    });
  });

  Scenario('A refresh with nothing new leaves the log as it was', ({ Given, When, Then }) => {
    let before: LiveLogEntry[] = [];
    let after: LiveLogEntry[] = [];
    Given('a log with a goal seen at 13:40', () => {
      before = appendToGameweekLog([], [event('goal')], AT_13_40);
    });
    When('a refresh brings no events', () => {
      after = appendToGameweekLog(before, [], AT_13_41);
    });
    Then('the log is unchanged', () => {
      expect(after).toBe(before);
    });
  });

  Scenario('A full log drops its oldest event', ({ Given, When, Then, And }) => {
    let log: LiveLogEntry[] = [];
    Given('a full log', () => {
      for (let index = 0; index < GAMEWEEK_LOG_MAX; index += 1) {
        log = appendToGameweekLog(log, [event(`event-${index}`)], AT_13_40);
      }
    });
    When('a new event is detected', () => {
      log = appendToGameweekLog(log, [event('newest')], AT_14_05);
    });
    Then('the log is still full', () => {
      expect(log).toHaveLength(GAMEWEEK_LOG_MAX);
    });
    And('the oldest event is gone', () => {
      expect(log[0]?.event.id).toBe('newest');
      expect(ids(log)).not.toContain('event-0');
    });
  });
});
