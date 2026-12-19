import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import { nextTween, tweenValueAt } from './number-ticker-tween';
import type { TickerTween } from './number-ticker-tween';

const feature = await loadFeature('./src/components/number-ticker/number-ticker-tween.feature');

const DURATION_MS = 400;
const SETTLED: TickerTween = { from: 1_000_000, to: 1_000_000, startedAt: 0 };
const SETTLED_AT = 1_000;

describeFeature(feature, (f) => {
  f.Scenario('A settled ticker eases from the number on screen', ({ Given, When, Then, And }) => {
    let tween: TickerTween;

    Given('the ticker shows 1000000 and has settled', () => {
      tween = SETTLED;
    });
    When('the target changes to 2000000', () => {
      tween = nextTween({
        previous: tween,
        to: 2_000_000,
        now: SETTLED_AT,
        durationMs: DURATION_MS,
        isReducedMotion: false,
      });
    });
    Then('the new tween starts from 1000000', () => {
      expect(tween.from).toBe(1_000_000);
      expect(tweenValueAt(tween, SETTLED_AT, DURATION_MS)).toBe(1_000_000);
    });
    And('it reaches 2000000 once the duration has passed', () => {
      expect(tweenValueAt(tween, SETTLED_AT + DURATION_MS, DURATION_MS)).toBe(2_000_000);
    });
  });

  f.Scenario('A new target that arrives mid-tween shows at once', ({ Given, When, Then }) => {
    let tween: TickerTween;

    Given('the ticker is easing from 1000000 to 2000000', () => {
      tween = { from: 1_000_000, to: 2_000_000, startedAt: SETTLED_AT };
    });
    When('the target changes to 2100000 after 150ms', () => {
      tween = nextTween({
        previous: tween,
        to: 2_100_000,
        now: SETTLED_AT + 150,
        durationMs: DURATION_MS,
        isReducedMotion: false,
      });
    });
    Then('the ticker shows 2100000 straight away', () => {
      expect(tweenValueAt(tween, SETTLED_AT + 150, DURATION_MS)).toBe(2_100_000);
    });
  });

  f.Scenario(
    'A target that changes faster than the duration always matches it',
    ({ Given, When, Then }) => {
      let tween: TickerTween;
      const mismatches: number[] = [];

      Given('the ticker shows 1000000 and has settled', () => {
        tween = SETTLED;
      });
      When('the target climbs by 10000 every 100ms for 3 seconds', () => {
        let target = 1_000_000;
        for (let now = SETTLED_AT + 100; now <= SETTLED_AT + 3000; now += 100) {
          target += 10_000;
          tween = nextTween({
            previous: tween,
            to: target,
            now,
            durationMs: DURATION_MS,
            isReducedMotion: false,
          });
          const shown = tweenValueAt(tween, now, DURATION_MS);
          if (shown !== target) mismatches.push(now);
        }
      });
      Then('the ticker shows each new target as soon as it arrives', () => {
        // The first change after a settled ticker may ease; every later one snaps.
        expect(mismatches.length).toBeLessThanOrEqual(1);
        expect(mismatches.every((at) => at === SETTLED_AT + 100)).toBe(true);
      });
    }
  );

  f.Scenario('Reduced motion shows every change at once', ({ Given, When, Then }) => {
    let tween: TickerTween;

    Given('the ticker shows 1000000 and has settled', () => {
      tween = SETTLED;
    });
    When('the target changes to 2000000 with reduced motion on', () => {
      tween = nextTween({
        previous: tween,
        to: 2_000_000,
        now: SETTLED_AT,
        durationMs: DURATION_MS,
        isReducedMotion: true,
      });
    });
    Then('the ticker shows 2000000 straight away', () => {
      expect(tweenValueAt(tween, SETTLED_AT, DURATION_MS)).toBe(2_000_000);
    });
  });
});
