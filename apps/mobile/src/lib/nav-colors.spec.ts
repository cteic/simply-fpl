import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import { colors } from '@simplyfpl/ui/theme';

import { NAV_HEADER_OPTIONS } from './nav-colors';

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
});
