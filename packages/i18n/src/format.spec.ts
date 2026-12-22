import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect, vi } from 'vitest';

import { formatNumber, formatOrdinal } from './format';

const feature = await loadFeature('./format.feature');

describeFeature(feature, ({ Scenario, AfterEachScenario }) => {
  let results: string[] = [];

  AfterEachScenario(() => {
    vi.unstubAllGlobals();
    results = [];
  });

  Scenario('English ordinals take the right suffix', ({ When, Then }) => {
    When('I format the ordinals 1, 2, 3, 4, 11, 12, 13, 21, 22, 23 and 101 in "en"', () => {
      results = [1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101].map((n) => formatOrdinal(n, 'en'));
    });
    Then('the results are "1st, 2nd, 3rd, 4th, 11th, 12th, 13th, 21st, 22nd, 23rd, 101st"', () => {
      expect(results.join(', ')).toBe(
        '1st, 2nd, 3rd, 4th, 11th, 12th, 13th, 21st, 22nd, 23rd, 101st'
      );
    });
  });

  Scenario('Other locales take their own suffix', ({ When, Then }) => {
    When('I format the ordinal 1 and 2 in "fr", 3 in "de", 4 in "es" and 5 in "ja"', () => {
      results = [
        formatOrdinal(1, 'fr'),
        formatOrdinal(2, 'fr'),
        formatOrdinal(3, 'de'),
        formatOrdinal(4, 'es'),
        formatOrdinal(5, 'ja'),
      ];
    });
    Then('the results are "1er, 2e, 3., 4.º, 5"', () => {
      expect(results.join(', ')).toBe('1er, 2e, 3., 4.º, 5');
    });
  });

  Scenario('Ordinals format on a runtime without plural rules', ({ Given, When, Then }) => {
    Given('the runtime has no Intl.PluralRules', () => {
      vi.stubGlobal('Intl', { ...Intl, PluralRules: undefined });
    });
    When('I format the ordinal 2 in "en"', () => {
      results = [formatOrdinal(2, 'en')];
    });
    Then('the result is "2nd"', () => {
      expect(results[0]).toBe('2nd');
    });
  });

  Scenario('A negative French ordinal keeps the first-place suffix', ({ When, Then }) => {
    When('I format the ordinal -1 in "fr"', () => {
      results = [formatOrdinal(-1, 'fr')];
    });
    Then('the result is "-1er"', () => {
      expect(results[0]).toBe('-1er');
    });
  });

  Scenario('A fixed number of decimals follows the locale', ({ When, Then }) => {
    When('I format 33.25 to one decimal in "en" and "de"', () => {
      results = [formatNumber(33.25, 'en', 1), formatNumber(33.25, 'de', 1)];
    });
    Then('the results are "33.3" and "33,3"', () => {
      expect(results).toEqual(['33.3', '33,3']);
    });
  });
});
