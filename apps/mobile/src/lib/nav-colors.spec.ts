import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import { colors, touchline } from '@simplyfpl/ui/theme';

import { NAV_HEADER_OPTIONS, TOUCHLINE_HEADER_OPTIONS, TOUCHLINE_TAB_OPTIONS } from './nav-colors';

const feature = await loadFeature('./nav-colors.feature');

describeFeature(feature, ({ Scenario }) => {
  Scenario('The header bar uses the page background colour', ({ Given, Then }) => {
    Given('the native header options', () => {});
    Then('the header background is the page background "#F6F7F4"', () => {
      expect(NAV_HEADER_OPTIONS.headerStyle.backgroundColor).toBe(colors.bg);
      expect(colors.bg).toBe('#F6F7F4');
    });
  });

  Scenario('Header titles are centred on Android as on iOS', ({ Given, Then }) => {
    Given('the native header options', () => {});
    Then('the header title is centred', () => {
      expect(NAV_HEADER_OPTIONS.headerTitleAlign).toBe('center');
    });
  });

  Scenario('Touchline uses the ink header and gold selected tab', ({ Given, Then }) => {
    Given('the Touchline navigation options', () => {});
    Then('the header matches the tab bar and active tabs use gold', () => {
      expect(TOUCHLINE_HEADER_OPTIONS.headerStyle.backgroundColor).toBe(touchline.ink);
      expect(TOUCHLINE_TAB_OPTIONS.tabBarStyle.backgroundColor).toBe(touchline.ink);
      expect(TOUCHLINE_TAB_OPTIONS.tabBarActiveTintColor).toBe(touchline.gold);
    });
  });
});
