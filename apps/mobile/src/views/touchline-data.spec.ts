import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type { FplLeagueStanding, LiveSquadEvent } from '@simplyfpl/types';

import { matchNote, tableRows } from './touchline-data';

const feature = await loadFeature('./touchline-data.feature');

function standing(entry: number, [rank, last]: [number, number], total: number): FplLeagueStanding {
  return {
    entry,
    id: entry,
    rank,
    last_rank: last,
    total,
    rank_sort: rank,
    entry_name: `Team ${entry}`,
    player_name: `Manager ${entry}`,
    event_total: 50,
  };
}

function goal(onBench: boolean): LiveSquadEvent {
  return {
    id: 'goal-4',
    kind: 'goal',
    elementId: 4,
    playerName: 'Okafor',
    isCaptain: !onBench,
    onBench,
    pointsDelta: onBench ? 0 : 8,
  };
}

describeFeature(feature, ({ Scenario }) => {
  Scenario('You move above a rival', ({ Given, When, Then, And }) => {
    let source: FplLeagueStanding[];
    let result: ReturnType<typeof tableRows>;

    Given('the manager has moved from third to second', () => {
      source = [standing(10, [1, 1], 1099), standing(20, [2, 3], 1096), standing(30, [3, 2], 1094)];
    });
    When('the Touchline table presents the standings', () => {
      result = tableRows(source, 20);
    });
    Then('the highlighted manager is up one with a zero gap', () => {
      expect(result[1]).toMatchObject({ isMe: true, gap: 0, movement: 1 });
    });
    And('rivals have signed gaps relative to the manager', () => {
      expect(result[0]).toMatchObject({ isMe: false, gap: 3, movement: 0 });
      expect(result[2]).toMatchObject({ isMe: false, gap: -2, movement: -1 });
    });
  });
  Scenario('The manager is off the current page', ({ Given, When, Then }) => {
    let source: FplLeagueStanding[];
    let result: ReturnType<typeof tableRows>;
    Given('the manager is missing from the current standings page', () => {
      source = [standing(10, [1, 0], 1099)];
    });
    When('the Touchline table presents the standings', () => {
      result = tableRows(source, 20);
    });
    Then('no personal gaps or highlighted rows are invented', () => {
      expect(result[0]?.gap).toBeUndefined();
      expect(result[0]).toMatchObject({ isMe: false, movement: 0 });
    });
  });
  Scenario('An active captain scores', ({ Given, Then }) => {
    let event: LiveSquadEvent;
    Given("the captain's goal updates the score", () => {
      event = goal(false);
    });
    Then('Frank celebrates the actual change in points', () => {
      const result = matchNote(event, [], 0);
      expect(result?.celebrate).toBe(true);
      expect(result?.note).toContain('Okafor');
      expect(result?.note).toContain('+8');
    });
  });
  Scenario('A goal on the bench', ({ Given, Then }) => {
    let event: LiveSquadEvent;
    Given('a substitute scores while three bonus points are pending', () => {
      event = goal(true);
    });
    Then('Frank mentions the provisional bonus instead of celebrating a bench goal', () => {
      const result = matchNote(event, [], 3);
      expect(result?.celebrate).toBe(false);
      expect(result?.note).toContain('3');
      expect(result?.note).toContain('provisional');
    });
  });
});
