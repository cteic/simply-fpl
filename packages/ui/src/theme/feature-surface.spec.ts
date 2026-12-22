import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type { FeatureGradientStops, FeatureSurfaceStyle } from './surfaces';
import { featureGradientStops, featureSurfaceStyle, resolveThemeName } from './surfaces';

const feature = await loadFeature('./src/theme/feature-surface.feature');

interface SurfaceWorld {
  themeName: string;
  stops: FeatureGradientStops | null;
  style: FeatureSurfaceStyle | null;
}

const world: SurfaceWorld = { themeName: 'stadium', stops: null, style: null };

function resolveSurface() {
  const theme = resolveThemeName(world.themeName);
  world.stops = featureGradientStops(theme);
  world.style = featureSurfaceStyle(theme, 'panel');
}

function expectGradient(first: string, last: string) {
  expect(world.stops?.[0]).toBe(first);
  expect(world.stops?.[2]).toBe(last);
}

describeFeature(feature, ({ Scenario }) => {
  Scenario('Touchline draws its night sky', ({ Given, When, Then, And }) => {
    Given('the active theme is "touchline"', () => {
      world.themeName = 'touchline';
    });
    When('the native feature surface is resolved', resolveSurface);
    Then('the gradient starts at "#1B3845" and ends at "#03101B"', () => {
      expectGradient('#1B3845', '#03101B');
    });
    And('the web surface uses the same colours', () => {
      expect(world.style?.backgroundImage).toContain('#1B3845');
      expect(world.style?.backgroundImage).toContain('#08192A');
      expect(world.style?.backgroundImage).toContain('#03101B');
    });
  });

  Scenario('Stadium draws the teal gradient', ({ Given, When, Then }) => {
    Given('the active theme is "stadium"', () => {
      world.themeName = 'stadium';
    });
    When('the native feature surface is resolved', resolveSurface);
    Then('the gradient starts at "#1A8A6E" and ends at "#0B4F49"', () => {
      expectGradient('#1A8A6E', '#0B4F49');
    });
  });

  Scenario('Bold draws the dark broadcast gradient', ({ Given, When, Then }) => {
    Given('the active theme is "bold"', () => {
      world.themeName = 'bold';
    });
    When('the native feature surface is resolved', resolveSurface);
    Then('the gradient starts at "#1B1B17" and ends at "#070706"', () => {
      expectGradient('#1B1B17', '#070706');
    });
  });

  Scenario('Quiet draws no gradient', ({ Given, When, Then, And }) => {
    Given('the active theme is "quiet"', () => {
      world.themeName = 'quiet';
    });
    When('the native feature surface is resolved', resolveSurface);
    Then('there is no gradient', () => {
      expect(world.stops).toBeNull();
    });
    And('the surface has a 1pt border', () => {
      expect(world.style?.borderWidth).toBe(1);
    });
  });

  Scenario('An unknown theme name falls back to Touchline', ({ Given, When, Then }) => {
    Given('the active theme is "unrecognised"', () => {
      world.themeName = 'unrecognised';
    });
    When('the native feature surface is resolved', resolveSurface);
    Then('the gradient starts at "#1B3845" and ends at "#03101B"', () => {
      expectGradient('#1B3845', '#03101B');
    });
  });
});
