'use client';

import type { ComponentProps, ReactNode } from 'react';

import { useThemeName, YStack } from 'tamagui';

import { featureSurfaceStyle, resolveThemeName } from '../../theme';
import type { FeatureSurfaceVariant } from '../../theme';

export interface FeatureSurfaceProps extends ComponentProps<typeof YStack> {
  children: ReactNode;
  variant?: FeatureSurfaceVariant;
}

/**
 * The themed "feature" surface behind heroes and stadium page headers: the
 * teal gradient on Stadium, dark ink on Bold, a light bordered card on Quiet.
 * Put text on it with the `$inverse*` tokens so it stays legible in each theme.
 */
export function FeatureSurface({ children, variant = 'panel', ...rest }: FeatureSurfaceProps) {
  const surface = featureSurfaceStyle(resolveThemeName(useThemeName()), variant);
  return (
    <YStack
      overflow="hidden"
      backgroundColor="$featureSurface"
      borderWidth={surface.borderWidth}
      borderColor="$featureBorder"
      style={{ backgroundImage: surface.backgroundImage }}
      {...rest}
    >
      {children}
    </YStack>
  );
}
