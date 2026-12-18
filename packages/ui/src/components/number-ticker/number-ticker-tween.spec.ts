import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import { retargetTween, tweenValueAt } from './number-ticker-tween';
import type { TickerTween } from './number-ticker-tween';

const feature = await loadFeature('./src/components/number-ticker/number-ticker-tween.feature');

const DURATION_MS = 700;

describeFeature(feature, (f) => {
  f.Scenario('A new target starts from the number on screen', ({ Given, When, Then, And }) => {
    let first: TickerTween;
    let second: TickerTween;
    let shownBefore = 0;

    Given('the ticker is easing from 1000000 to 2000000', () => {
      first = retargetTween({
        previous: { from: 1_000_000, to: 1_000_000, startedAt: 0 },
        to: 2_000_000,
        now: 0,
        durationMs: DURATION_MS,
      });
    });
    When('the target changes to 2100000 after 350ms', () => {
      shownBefore = tweenValueAt(first, 350, DURATION_MS);
      second = retargetTween({ previous: first, to: 2_100_000, now: 350, durationMs: DURATION_MS });
    });
    Then('the new tween starts from the value shown at 350ms', () => {
      expect(second.from).toBe(shownBefore);
      expect(second.from).toBeGreaterThan(1_000_000);
    });
    And('the value shown does not jump backwards', () => {
      expect(tweenValueAt(second, 351, DURATION_MS)).toBeGreaterThanOrEqual(shownBefore);
    });
  });

  f.Scenario(
    'A target that changes faster than the duration still converges',
    ({ Given, When, Then }) => {
      let tween: TickerTween;
      let target = 1_000_000;
      let shown = 0;

      Given('the ticker shows 1000000', () => {
        tween = { from: target, to: target, startedAt: 0 };
      });
      When('the target climbs by 10000 every 100ms for 3 seconds', () => {
        for (let now = 100; now <= 3000; now += 100) {
          target += 10_000;
          tween = retargetTween({ previous: tween, to: target, now, durationMs: DURATION_MS });
        }
        shown = tweenValueAt(tween, 3000, DURATION_MS);
      });
      Then('the value shown ends within 2% of the final target', () => {
        expect(Math.abs(shown - target) / target).toBeLessThan(0.02);
      });
    }
  );
});
