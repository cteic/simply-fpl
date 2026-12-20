import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import {
  isValidSecureStoreKey,
  LOCALE_SECURE_STORE_KEY,
  THEME_SECURE_STORE_KEY,
  toSecureStoreKey,
} from './secure-store-keys';

const feature = await loadFeature('./secure-store-keys.feature');

const world = { key: '' };

describeFeature(feature, ({ Scenario }) => {
  Scenario('The theme key is accepted by SecureStore', ({ Given, Then }) => {
    Given('the key the app stores the theme under', () => {
      world.key = THEME_SECURE_STORE_KEY;
    });
    Then('SecureStore accepts the key', () => {
      expect(isValidSecureStoreKey(world.key)).toBe(true);
    });
  });

  Scenario('The language key is accepted by SecureStore', ({ Given, Then }) => {
    Given('the key the app stores the language under', () => {
      world.key = LOCALE_SECURE_STORE_KEY;
    });
    Then('SecureStore accepts the key', () => {
      expect(isValidSecureStoreKey(world.key)).toBe(true);
    });
  });

  Scenario('A shared key with a colon is made safe', ({ Given, When, Then }) => {
    Given('the shared storage key "simplyfpl:theme"', () => {
      world.key = 'simplyfpl:theme';
    });
    When('it is converted for SecureStore', () => {
      world.key = toSecureStoreKey(world.key);
    });
    Then('the key is "simplyfpl_theme"', () => {
      expect(world.key).toBe('simplyfpl_theme');
    });
  });
});
