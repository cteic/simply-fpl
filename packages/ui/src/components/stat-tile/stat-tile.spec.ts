import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import { statTileToneStyle } from './stat-tile-tone';
import type { StatTileTone, StatTileToneStyle } from './stat-tile-tone';

const feature = await loadFeature('./src/components/stat-tile/stat-tile.feature');

const ALL_TONES: StatTileTone[] = ['positive', 'brand', 'warning', 'neutral', 'negative'];

interface ToneScenario {
  name: string;
  tone: StatTileTone;
  expectedSurface: string;
  expectedBorder: string;
}

describeFeature(feature, (f) => {
  function toneScenario({ name, tone, expectedSurface, expectedBorder }: ToneScenario) {
    f.Scenario(name, ({ When, Then, And }) => {
      let style: StatTileToneStyle;
      When(`the tile tone is "${tone}"`, () => {
        style = statTileToneStyle(tone);
      });
      Then(`the tile surface is "${expectedSurface}"`, () => {
        expect(style.backgroundColor).toBe(expectedSurface);
      });
      And(`the tile accent border is "${expectedBorder}"`, () => {
        expect(style.borderLeftColor).toBe(expectedBorder);
      });
    });
  }

  toneScenario({
    name: 'Positive tiles get the positive tint and accent',
    tone: 'positive',
    expectedSurface: '$positiveBg',
    expectedBorder: '$positive',
  });
  toneScenario({
    name: 'Brand tiles get the brand tint and accent',
    tone: 'brand',
    expectedSurface: '$brandBg',
    expectedBorder: '$brand',
  });
  toneScenario({
    name: 'Warning tiles get the warning tint and accent',
    tone: 'warning',
    expectedSurface: '$warningBg',
    expectedBorder: '$warning',
  });
  toneScenario({
    name: 'Neutral tiles stay on surface with a strong border',
    tone: 'neutral',
    expectedSurface: '$surface',
    expectedBorder: '$borderStrong',
  });
  toneScenario({
    name: 'Negative tiles stay on surface to avoid reading as an error',
    tone: 'negative',
    expectedSurface: '$surface',
    expectedBorder: '$negative',
  });

  f.Scenario('Every tile uses tokenised colours only', ({ When, Then }) => {
    let styles: StatTileToneStyle[];
    When('every tile tone is mapped', () => {
      styles = ALL_TONES.map(statTileToneStyle);
    });
    Then('no mapped colour is a bespoke hex value', () => {
      for (const style of styles) {
        expect(style.backgroundColor.startsWith('$')).toBe(true);
        expect(style.borderLeftColor.startsWith('$')).toBe(true);
      }
    });
  });
});
