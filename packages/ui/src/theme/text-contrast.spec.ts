import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type { ThemeName } from '@simplyfpl/types';

import { config } from '../../tamagui.config';
import { LOCKED_BADGE } from '../components/price-row/price-row';
import { touchline } from './touchline';

const feature = await loadFeature('./src/theme/text-contrast.feature');

const AA_NORMAL_TEXT = 4.5;

// Light surfaces shared by every theme. Stadium and bold feature surfaces are
// dark teal and ink; text on them uses the inverse ladder, not subtle text.
const SHARED_SURFACES = [
  'background',
  'surface',
  'positiveBg',
  'negativeBg',
  'warningBg',
  'infoBg',
  'brandBg',
  'youRow',
  'youRowHover',
];

const SURFACES_BY_THEME: Record<ThemeName, string[]> = {
  touchline: SHARED_SURFACES,
  stadium: SHARED_SURFACES,
  bold: SHARED_SURFACES,
  quiet: [...SHARED_SURFACES, 'featureSurface', 'stadium3'],
};

function hasHexVal(value: unknown): value is { val: string } {
  return (
    typeof value === 'object' &&
    value !== null &&
    'val' in value &&
    typeof value.val === 'string' &&
    /^#[0-9A-Fa-f]{6}$/.test(value.val)
  );
}

function themeHex(theme: ThemeName, token: string): string {
  const value: unknown = Reflect.get(config.themes[theme], token);
  if (!hasHexVal(value)) {
    throw new Error(`${theme}.${token} is not a 6-digit hex colour`);
  }
  return value.val;
}

function channel(hex: string, offset: number): number {
  const c = parseInt(hex.slice(offset, offset + 2), 16) / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  return 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
}

function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

describeFeature(feature, (f) => {
  function themeScenario(name: string, theme: ThemeName) {
    f.Scenario(name, ({ Given, When, Then, And }) => {
      let ratios: Record<string, number> = {};

      Given(`the "${theme}" theme`, () => {
        expect(config.themes[theme]).toBeDefined();
      });

      When('subtle text is measured against each of its surfaces', () => {
        const subtle = themeHex(theme, 'colorSubtle');
        ratios = Object.fromEntries(
          SURFACES_BY_THEME[theme].map((surface) => [
            surface,
            contrastRatio(subtle, themeHex(theme, surface)),
          ])
        );
      });

      Then('every contrast ratio is at least 4.5 to 1', () => {
        const failing = Object.entries(ratios).filter(([, ratio]) => ratio < AA_NORMAL_TEXT);
        expect(failing).toEqual([]);
      });

      And('subtle text is lighter than muted text', () => {
        expect(luminance(themeHex(theme, 'colorSubtle'))).toBeGreaterThan(
          luminance(themeHex(theme, 'colorMuted'))
        );
      });
    });
  }

  themeScenario('Touchline subtle text meets AA on every surface', 'touchline');
  themeScenario('Stadium subtle text meets AA on every surface', 'stadium');
  themeScenario('Bold subtle text meets AA on every surface', 'bold');
  themeScenario('Quiet subtle text meets AA on every surface', 'quiet');

  f.Scenario('Touchline matchday text is legible', ({ Given, Then }) => {
    let pairs: [string, string][] = [];
    Given('the Touchline pitch, table and match notes', () => {
      const { gold, paper, night, ink, cream, slate, mint, pale, grass, stripe } = touchline;
      pairs = [
        [ink, paper],
        [night, gold],
        [gold, slate],
        [mint, night],
        [pale, slate],
        [cream, grass],
        [cream, stripe],
      ];
    });

    Then('each foreground and background pair meets AA for normal text', () => {
      expect(pairs.filter(([fg, bg]) => contrastRatio(fg, bg) < AA_NORMAL_TEXT)).toEqual([]);
    });
  });

  f.Scenario('The locked price badge is readable on every theme', ({ Given, Then }) => {
    let text = '';
    let background = '';

    Given('the locked price badge colours', () => {
      text = LOCKED_BADGE.color;
      background = LOCKED_BADGE.backgroundColor;
    });

    Then('its text meets AA on its background in every theme', () => {
      const themes: ThemeName[] = ['touchline', 'stadium', 'bold', 'quiet'];
      const failing = themes.filter(
        (theme) =>
          contrastRatio(themeHex(theme, text), themeHex(theme, background)) < AA_NORMAL_TEXT
      );
      expect(failing).toEqual([]);
    });
  });
});
