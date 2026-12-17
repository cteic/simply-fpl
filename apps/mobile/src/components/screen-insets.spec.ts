import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import { screenPadding } from './screen-insets';
import type { ScreenPadding } from './screen-insets';

const feature = await loadFeature('./screen-insets.feature');

const world: { topInset: boolean; padding: ScreenPadding | null } = {
  topInset: false,
  padding: null,
};

const STATUS_BAR = 62;

describeFeature(feature, ({ Scenario }) => {
  Scenario(
    'A headerless screen pins the status bar inset outside the scroll',
    ({ Given, When, Then, And }) => {
      Given('a screen with no native header on a phone with a 62pt status bar', () => {
        world.topInset = true;
      });
      When('the screen padding is worked out', () => {
        world.padding = screenPadding(world.topInset, STATUS_BAR);
      });
      Then('the fixed frame is padded by 62pt', () => {
        expect(world.padding?.frameTop).toBe(62);
      });
      And('the scrolling content starts 6pt below it', () => {
        expect(world.padding?.contentTop).toBe(6);
      });
    }
  );

  Scenario(
    'A screen under a native header needs no status bar inset',
    ({ Given, When, Then, And }) => {
      Given('a screen under a native header on a phone with a 62pt status bar', () => {
        world.topInset = false;
      });
      When('the screen padding is worked out', () => {
        world.padding = screenPadding(world.topInset, STATUS_BAR);
      });
      Then('the fixed frame is padded by 0pt', () => {
        expect(world.padding?.frameTop).toBe(0);
      });
      And('the scrolling content starts 12pt below it', () => {
        expect(world.padding?.contentTop).toBe(12);
      });
    }
  );
});
