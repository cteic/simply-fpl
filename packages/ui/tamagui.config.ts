import { shorthands } from '@tamagui/shorthands';
import { createFont, createTamagui, createTokens } from 'tamagui';

import { animations } from './src/theme/animations';
import { colors } from './src/theme/colors';
import { FONT_FAMILIES } from './src/theme/font-families';
import { radius, size, space, zIndex } from './src/theme/spacing';
import { touchline } from './src/theme/touchline';

/**
 * SimplyFPL Tamagui Configuration
 * --------------------------------
 * Tokens are derived from the prototype at apps/web/design/simplyfpl-demo.html
 * and documented in packages/ui/DESIGN_SYSTEM.md.
 *
 * Reference values come from src/theme/* — those files are the single source
 * of truth and are also consumed directly by React Native StyleSheet code
 * if/when needed.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Animations
// ─────────────────────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────────────────────
// Fonts
// ─────────────────────────────────────────────────────────────────────────────

const dmSans = createFont({
  family: FONT_FAMILIES.body,
  size: {
    1: 9.2, // tiny meta / progress labels (0.61rem at 15px base)
    2: 10, // section labels uppercase (0.67rem)
    3: 10.6, // delta chips (0.71rem)
    4: 11, // secondary meta (0.73rem)
    5: 11.4, // filter buttons (0.76rem)
    6: 11.7, // footer note (0.78rem)
    7: 11.9, // button (0.79rem)
    8: 12, // body / table data (0.8rem)
    9: 12.2, // nav link (0.815rem)
    10: 12.3, // pitch title (0.82rem)
    11: 12.75, // card heading (0.85rem)
    12: 13.5, // logo (0.9rem)
    13: 21, // page title (1.4rem)
    14: 30, // stat hero numbers (2rem)
  },
  lineHeight: {
    1: 13,
    2: 14,
    3: 15,
    4: 16,
    5: 17,
    6: 18,
    7: 18,
    8: 19,
    9: 19,
    10: 20,
    11: 20,
    12: 21,
    13: 25,
    14: 30,
  },
  weight: {
    1: '400',
    2: '450',
    3: '500',
    4: '600',
    5: '700',
  },
  letterSpacing: {
    1: -0.04, // hero numbers (em-equivalent at their size)
    2: -0.035, // page titles
    3: -0.025, // logo
    4: -0.02, // card headings
    5: -0.015, // body
    6: -0.01, // small UI
    7: 0,
    8: 0.04, // small caps badges
    9: 0.05, // live pill
    10: 0.07, // section labels
    11: 0.08, // section titles
  },
  face: {
    400: { normal: 'DMSans-Regular' },
    500: { normal: 'DMSans-Medium' },
    600: { normal: 'DMSans-SemiBold' },
    700: { normal: 'DMSans-Bold' },
  },
});

const dmMono = createFont({
  family: FONT_FAMILIES.mono,
  size: {
    1: 8.7, // tiny mono (0.58rem)
    2: 9.5, // pos numbers, bench badges (0.63rem)
    3: 10, // small mono (0.67rem)
    4: 11.25, // table positions (0.75rem)
    5: 12, // body mono (0.8rem)
    6: 12.75, // strong mono (0.85rem)
    7: 30, // hero numbers (2rem)
  },
  lineHeight: {
    1: 12,
    2: 13,
    3: 14,
    4: 15,
    5: 16,
    6: 17,
    7: 30,
  },
  weight: {
    1: '300',
    2: '400',
    3: '500',
  },
  letterSpacing: {
    1: -0.04,
    2: 0,
  },
  face: {
    300: { normal: 'DMMono-Light' },
    400: { normal: 'DMMono-Regular' },
    500: { normal: 'DMMono-Medium' },
  },
});

// ─────────────────────────────────────────────────────────────────────────────
// Themes
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Light theme is the primary (and currently only) theme.
 * Dark theme can be added later by mapping the same semantic names to dark
 * equivalents. The prototype is light-only.
 */
const light = {
  // Surfaces
  background: colors.bg,
  surface: colors.surface,
  border: colors.border,
  borderStrong: colors.border2,

  // Text
  color: colors.t1,
  colorMuted: colors.t2,
  colorSubtle: colors.t3,

  // Semantic
  positive: colors.green,
  positiveBg: colors.gbg,
  positiveBorder: colors.gmid,
  negative: colors.red,
  negativeBg: colors.rbg,
  danger: colors.red,
  warning: colors.amber,
  warningBg: colors.abg,
  warningBorder: colors.amid,
  info: colors.blue,
  infoBg: colors.bbg,

  // Brand (mono lockup wordmark + s. favicon)
  brand: colors.brand,
  brandHover: colors.brandHover,
  brandBg: colors.brandBg,

  // Position shirt backgrounds
  shirtGk: colors.shirtGk,
  shirtDef: colors.shirtDef,
  shirtMid: colors.shirtMid,
  shirtFwd: colors.shirtFwd,
  shirtBch: colors.shirtBch,

  // FDR scale
  fdr1: colors.fdr1,
  fdr2: colors.fdr2,
  fdr3: colors.fdr3,
  fdr4: colors.fdr4,
  fdr5: colors.fdr5,

  // Special highlight rows
  youRow: colors.youRow,
  youRowHover: colors.youRowHover,

  // Buttons
  buttonPrimary: colors.t1,
  buttonPrimaryHover: colors.buttonHover,

  // Stadium surfaces (teal gradient stops)
  stadium1: colors.stadium1,
  stadium2: colors.stadium2,
  stadium3: colors.stadium3,
  stadium4: colors.stadium4,
  stadiumAccent: colors.stadiumAccent,
  stadiumAccentStrong: colors.stadiumAccentStrong,
  stadiumDanger: colors.stadiumDanger,

  // Inverse content (white-on-teal text ladder)
  inverse: colors.inverse,
  inverseStrong: colors.inverseStrong,
  inverseMuted: colors.inverseMuted,
  inverseSoft: colors.inverseSoft,
  inverseFaint: colors.inverseFaint,

  // Overlay scale (white fills / borders on teal)
  overlay1: colors.overlay1,
  overlay2: colors.overlay2,
  overlay3: colors.overlay3,
  overlay4: colors.overlay4,
  overlay5: colors.overlay5,
  overlay6: colors.overlay6,
};

const stadium = {
  ...light,
  featureSurface: colors.brand,
  featureBorder: colors.transparent,
};

// The scoreboard and match panels have their own dark inks. Existing form
// controls on the rest of the site keep their high-contrast light surfaces.
const touchlineTheme = {
  ...stadium,
  background: touchline.cream,
  color: touchline.ink,
  buttonPrimary: touchline.ink,
  buttonPrimaryHover: touchline.slate,
  featureSurface: touchline.night,
  stadium1: touchline.slate,
  stadium2: touchline.night,
  stadium3: touchline.deep,
  stadium4: touchline.ink,
  stadiumAccent: touchline.mint,
  stadiumAccentStrong: touchline.gold,
  inverse: touchline.snow,
  inverseStrong: touchline.cream,
  inverseMuted: touchline.pale,
};

const bold = {
  ...stadium,
  featureSurface: colors.ink,
  featureBorder: colors.transparent,
};

const quiet = {
  ...stadium,
  featureSurface: colors.surface,
  featureBorder: colors.border,
  inverse: colors.t1,
  inverseStrong: colors.t1,
  inverseMuted: colors.t2,
  inverseSoft: colors.t2,
  inverseFaint: colors.t3,
  overlay1: colors.neutralFaint,
  overlay2: colors.neutralSoft,
  overlay3: colors.border,
  overlay4: colors.border2,
  overlay5: colors.border2,
  overlay6: colors.t3,
  stadiumAccent: colors.brand,
  stadiumAccentStrong: colors.brandHover,
  stadiumDanger: colors.red,
  stadium3: colors.white,
};

// ─────────────────────────────────────────────────────────────────────────────
// Tokens
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Tamagui 3 reads a colour token before a theme value of the same name. A token
 * that shares a theme role's name would pin that role and stop a theme such as
 * `quiet` from changing it, so those names live in the themes only.
 */
function withoutThemeRoles<T extends Record<string, string>>(
  palette: T,
  theme: Record<string, string>
): Partial<T> {
  const tokens: Partial<T> = {};
  for (const name in palette) {
    if (!(name in theme)) {
      tokens[name] = palette[name];
    }
  }
  return tokens;
}

// `transparent` is a CSS keyword, which Tamagui 3 refuses as a token name.
// Tamagui 3 also keeps theme values in root CSS variables named --t0, --t1 and
// so on, and writes each colour token to a root variable of the same name. The
// text tokens t1 to t3 would overwrite those values, so they get longer names.
const { transparent: _cssKeyword, t1: text1, t2: text2, t3: text3, ...palette } = colors;

const tokens = createTokens({
  color: { ...withoutThemeRoles(palette, stadium), text1, text2, text3 },
  space,
  size,
  radius,
  zIndex,
});

// ─────────────────────────────────────────────────────────────────────────────
// Config
// ─────────────────────────────────────────────────────────────────────────────

export const config = createTamagui({
  settings: {
    defaultFont: 'body',
    shouldAddPrefersColorThemes: false,
  },
  animations,
  fonts: {
    body: dmSans,
    mono: dmMono,
  },
  themes: {
    light: stadium,
    touchline: touchlineTheme,
    stadium,
    bold,
    quiet,
  },
  tokens,
  shorthands,
  media: {
    sm: { maxWidth: 680 },
    md: { maxWidth: 960 },
    lg: { minWidth: 961 },
  },
});

export default config;

export type AppConfig = typeof config;

declare module 'tamagui' {
  interface TamaguiCustomConfig extends AppConfig {}
}
