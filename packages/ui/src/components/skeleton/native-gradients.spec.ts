import { createElement } from 'react';

import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, vi } from 'vitest';

const feature = await loadFeature('./src/components/skeleton/native-gradients.feature');

// Each render resets modules and imports Tamagui cold, which takes over the
// default 5 seconds on a busy CI runner.
vi.setConfig({ testTimeout: 30_000 });

// Metro picks `shimmer.native.ts` on a device. Vitest does not, so the native
// render swaps it in by hand.
async function renderSkeleton(platform: 'web' | 'native'): Promise<string> {
  vi.resetModules();
  if (platform === 'native') {
    vi.doMock('./shimmer', () => import('./shimmer.native'));
  } else {
    vi.doUnmock('./shimmer');
  }
  const { TamaguiProvider } = await import('tamagui');
  const { default: config } = await import('../../../tamagui.config');
  const { Skeleton } = await import('./skeleton');
  return renderToStaticMarkup(
    createElement(
      TamaguiProvider,
      { config, defaultTheme: 'light' },
      createElement(Skeleton, { id: 'block', width: 20, height: 10 })
    )
  );
}

describeFeature(feature, (f) => {
  f.Scenario('The native skeleton is a plain block', ({ When, Then }) => {
    let html = '';

    When('the skeleton is rendered for native', async () => {
      html = await renderSkeleton('native');
    });
    Then('it sets no background image', () => {
      expect(html).toContain('id="block"');
      expect(html).not.toContain('gradient');
      expect(html).not.toContain('sfShimmer');
    });
  });

  f.Scenario('The web skeleton keeps its shimmer', ({ When, Then }) => {
    let html = '';

    When('the skeleton is rendered for web', async () => {
      html = await renderSkeleton('web');
    });
    Then('it sets a gradient that moves', () => {
      expect(html).toContain('id="block"');
      expect(html).toContain('linear-gradient');
      expect(html).toContain('sfShimmer');
    });
  });
});
