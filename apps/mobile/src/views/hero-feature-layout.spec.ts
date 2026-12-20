import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import { HERO_FEATURE_CARD } from './hero-feature-layout';

const feature = await loadFeature('./hero-feature-layout.feature');

describeFeature(feature, ({ Scenario }) => {
  Scenario('Cards span the full width with no cap', ({ Given, Then }) => {
    Given('the landing feature cards on a phone', () => {});
    Then('each card spans the full width with no width cap', () => {
      expect(HERO_FEATURE_CARD.width).toBe('100%');
      expect(HERO_FEATURE_CARD.maxWidth).toBe('100%');
    });
  });
});
