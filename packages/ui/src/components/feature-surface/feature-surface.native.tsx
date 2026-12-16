import type { ComponentProps, ReactNode } from 'react';

import { StyleSheet } from 'react-native';

import { LinearGradient } from 'expo-linear-gradient';

import { useThemeName, YStack } from 'tamagui';

import { featureGradientStops, featureSurfaceStyle, resolveThemeName } from '../../theme';
import type { FeatureSurfaceVariant } from '../../theme';

export interface FeatureSurfaceProps extends ComponentProps<typeof YStack> {
  children: ReactNode;
  variant?: FeatureSurfaceVariant;
}

// React Native has no radial gradient, so the stops run top-right to
// bottom-left as a linear approximation of the web surface.
const GRADIENT_LOCATIONS = [0, 0.45, 1] as const;

export function FeatureSurface({ children, variant = 'panel', ...rest }: FeatureSurfaceProps) {
  const themeName = resolveThemeName(useThemeName());
  const surface = featureSurfaceStyle(themeName, variant);
  const stops = featureGradientStops(themeName);
  return (
    <YStack
      overflow="hidden"
      backgroundColor="$featureSurface"
      borderWidth={surface.borderWidth}
      borderColor="$featureBorder"
      {...rest}
    >
      {stops ? (
        <LinearGradient
          colors={stops}
          locations={GRADIENT_LOCATIONS}
          start={{ x: 0.9, y: 0 }}
          end={{ x: 0.1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      {children}
    </YStack>
  );
}
