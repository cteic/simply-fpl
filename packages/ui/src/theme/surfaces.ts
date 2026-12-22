import type { ThemeName } from '@simplyfpl/types';

import { colors } from './colors';
import { stadiumGradient, stadiumHeroGradient } from './gradients';
import { touchline } from './touchline';

const touchlineGradient = `linear-gradient(150deg, ${touchline.slate}, ${touchline.night} 45%, ${touchline.deep})`;
const boldGradient = `radial-gradient(125% 125% at 88% -15%, ${colors.ink2} 0%, ${colors.ink} 55%, ${colors.ink3} 100%)`;
const boldGlow = `radial-gradient(80% 70% at 50% -15%, rgba(94,234,212,0.12), transparent 60%)`;
const boldHeroGradient = `${boldGlow}, ${boldGradient}`;

export function resolveThemeName(name: string): ThemeName {
  return name === 'bold' || name === 'quiet' || name === 'stadium' ? name : 'touchline';
}

export type FeatureSurfaceVariant = 'panel' | 'hero';

export interface FeatureSurfaceStyle {
  backgroundImage?: string;
  borderWidth: number;
}

export function featureSurfaceStyle(
  theme: ThemeName,
  variant: FeatureSurfaceVariant
): FeatureSurfaceStyle {
  if (theme === 'touchline') {
    return { backgroundImage: touchlineGradient, borderWidth: 0 };
  }
  if (theme === 'quiet') {
    return { borderWidth: 1 };
  }
  if (theme === 'bold') {
    return {
      backgroundImage: variant === 'hero' ? boldHeroGradient : boldGradient,
      borderWidth: 0,
    };
  }
  return {
    backgroundImage: variant === 'hero' ? stadiumHeroGradient : stadiumGradient,
    borderWidth: 0,
  };
}

export type FeatureGradientStops = readonly [string, string, string];

/**
 * Colour stops for a native feature surface. React Native has no CSS
 * backgroundImage, so a native surface draws these with a linear gradient.
 * Quiet has no gradient: its light surface comes from the `$featureSurface`
 * theme token alone.
 */
export function featureGradientStops(theme: ThemeName): FeatureGradientStops | null {
  if (theme === 'touchline') return [touchline.slate, touchline.night, touchline.deep];
  if (theme === 'quiet') return null;
  if (theme === 'bold') return [colors.ink2, colors.ink, colors.ink3];
  return [colors.stadium1, colors.stadium2, colors.stadium3];
}
