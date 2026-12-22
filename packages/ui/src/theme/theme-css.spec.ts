import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import { config } from '../../tamagui.config';

const feature = await loadFeature('./src/theme/theme-css.feature');

describeFeature(feature, (f) => {
  f.Scenario('Every app theme gets a CSS selector', ({ Given, Then, And }) => {
    let css = '';
    Given('the generated design-system CSS', () => {
      css = config.getCSS();
      expect(css.length).toBeGreaterThan(0);
    });
    Then('it has a rule for the "stadium" theme', () => {
      expect(css).toContain(':root .t_stadium');
    });
    And('it has a rule for the "bold" theme', () => {
      expect(css).toContain(':root .t_bold');
    });
    And('it has a rule for the "quiet" theme', () => {
      expect(css).toContain(':root .t_quiet');
    });
    And('it has a rule for the "touchline" theme', () => {
      expect(css).toContain(':root .t_touchline');
    });
  });

  f.Scenario('Theme classes are written to the page', ({ Given, Then }) => {
    let addThemeClassName: unknown;
    Given('the Tamagui settings', () => {
      addThemeClassName = config.settings.addThemeClassName;
    });
    Then('theme class names are not turned off', () => {
      expect(addThemeClassName).not.toBe(false);
    });
  });

  f.Scenario('Web animations keep animatable styles', ({ Given, Then }) => {
    let inputStyle: unknown;
    Given('the animation driver used on web', () => {
      inputStyle = config.animations.inputStyle;
    });
    Then('it writes styles as CSS', () => {
      expect(inputStyle).toBe('css');
    });
  });
});
