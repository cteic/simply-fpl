import { createTheme } from '@cteic/tokens';

/**
 * SimplyFPL's colours mapped onto the shared design-token roles from
 * `@cteic/tokens`. Each override is a SimplyFPL colour; every role without an
 * override is derived from the olive neutral and teal accent scales.
 *
 * Quiet is the light palette behind the app's surfaces, text and status
 * colours. Bold is the dark ink palette used for feature surfaces: its muted
 * text and border are white at 72% and 12% over ink, flattened to hex.
 */
export const quietTheme = createTheme({
  name: 'simply-fpl-quiet',
  label: 'Quiet',
  mode: 'light',
  neutral: 'olive',
  accent: 'teal',
  overrides: {
    bg: '#F6F7F4',
    surface: '#FFFFFF',
    text: '#15201A',
    textMuted: '#566055',
    border: '#E2E4DC',
    primary: '#0F766E',
    primaryHover: '#115E59',
    onPrimary: '#FFFFFF',
    danger: '#C2333B',
    errorText: '#C2333B',
    successText: '#15803D',
    successBg: '#EAF7EE',
    dangerText: '#C2333B',
    dangerBg: '#FBEBEC',
    warningText: '#B45309',
    warningBg: '#FFFBEB',
    infoText: '#2563EB',
    infoBg: '#EFF6FF',
  },
});

export const boldTheme = createTheme({
  name: 'simply-fpl-bold',
  label: 'Bold',
  mode: 'dark',
  neutral: 'olive',
  accent: 'teal',
  overrides: {
    bg: '#0E0E0C',
    surface: '#1B1B17',
    text: '#FFFFFF',
    textMuted: '#BBBBBB',
    border: '#2B2B29',
    primary: '#5EEAD4',
    onPrimary: '#0E0E0C',
  },
});
