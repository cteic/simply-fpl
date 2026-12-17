import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { auditTheme, type ContrastFailure, type Theme } from '@cteic/tokens';
import { expect } from 'vitest';

import { colors } from './colors';
import { boldTheme, quietTheme } from './foundry-themes';

const feature = await loadFeature('./src/theme/foundry-themes.feature');

// Every colour token as it was before the move to shared roles.
const BEFORE: Record<string, string> = {
  bg: '#F6F7F4',
  surface: '#FFFFFF',
  border: '#E2E4DC',
  border2: '#CDD0C5',
  t1: '#15201A',
  t2: '#566055',
  t3: '#666F64',
  green: '#15803D',
  gbg: '#EAF7EE',
  gmid: '#C6EBD2',
  red: '#C2333B',
  rbg: '#FBEBEC',
  amber: '#B45309',
  abg: '#FFFBEB',
  amid: '#FDE68A',
  blue: '#2563EB',
  bbg: '#EFF6FF',
  shirtGk: '#FEF3C7',
  shirtDef: '#DBEAFE',
  shirtMid: '#DCFCE7',
  shirtFwd: '#FCE7F3',
  shirtBch: '#F3F4F6',
  fdr1: '#16A34A',
  fdr2: '#65A30D',
  fdr3: '#CA8A04',
  fdr4: '#EA580C',
  fdr5: '#DC2626',
  brand: '#0F766E',
  brandHover: '#115E59',
  brandBg: '#F0FDFA',
  youRow: '#F5F5FF',
  youRowHover: '#EDEDFD',
  buttonHover: '#2D2D2A',
  stadium1: '#1A8A6E',
  stadium2: '#0F766E',
  stadium3: '#0B4F49',
  stadium4: '#082E2A',
  stadiumAccent: '#34D399',
  stadiumAccentStrong: '#38E4A5',
  stadiumDanger: '#FCA5A5',
  inverse: '#FFFFFF',
  inverseStrong: 'rgba(255,255,255,0.8)',
  inverseMuted: 'rgba(255,255,255,0.72)',
  inverseSoft: 'rgba(255,255,255,0.55)',
  inverseFaint: 'rgba(255,255,255,0.4)',
  overlay1: 'rgba(255,255,255,0.06)',
  overlay2: 'rgba(255,255,255,0.1)',
  overlay3: 'rgba(255,255,255,0.12)',
  overlay4: 'rgba(255,255,255,0.18)',
  overlay5: 'rgba(255,255,255,0.28)',
  overlay6: 'rgba(255,255,255,0.45)',
  ink: '#0E0E0C',
  ink2: '#1B1B17',
  ink3: '#070706',
  neutralFaint: 'rgba(20,20,16,0.03)',
  neutralSoft: 'rgba(20,20,16,0.06)',
  white: '#FFFFFF',
  black: '#000000',
  transparent: 'transparent',
};

const PALETTES: Record<string, Theme> = { quiet: quietTheme, bold: boldTheme };

describeFeature(feature, (f) => {
  f.Scenario('Every colour token keeps its value', ({ Given, Then }) => {
    let current: Record<string, string> = {};

    Given('the colour tokens', () => {
      current = { ...colors };
    });

    Then('each token has the same value it had before the move', () => {
      expect(current).toEqual(BEFORE);
    });
  });

  function auditScenario(name: string, palette: string) {
    f.Scenario(name, ({ Given, Then }) => {
      let failures: ContrastFailure[] = [];

      Given(`the "${palette}" palette`, () => {
        const theme = PALETTES[palette];
        expect(theme).toBeDefined();
        failures = theme === undefined ? [] : auditTheme(theme);
      });

      Then('the audit finds no contrast failures', () => {
        expect(failures).toEqual([]);
      });
    });
  }

  auditScenario('Quiet passes the contrast audit', 'quiet');
  auditScenario('Bold passes the contrast audit', 'bold');
});
