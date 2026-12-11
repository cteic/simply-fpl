import { createElement } from 'react';

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, vi } from 'vitest';

const feature = await loadFeature('./src/components/skeleton/native-gradients.feature');

const COMPONENTS_DIR = './src/components';

// A native build takes `x.native.tsx` over `x.tsx`, so a file with a native
// sibling never reaches the device.
function nativeSourceFiles(): string[] {
  const files = readdirSync(COMPONENTS_DIR, { recursive: true, encoding: 'utf8' }).filter(
    (file) => /\.tsx?$/.test(file) && !file.endsWith('.spec.ts')
  );
  const all = new Set(files);
  return files.filter(
    (file) =>
      file.includes('.native.') ||
      !['.native.ts', '.native.tsx'].some((suffix) => all.has(file.replace(/\.tsx?$/, suffix)))
  );
}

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

  f.Scenario('No component sends a CSS background image to native', ({ When, Then }) => {
    let files: string[] = [];

    When('the files a native build resolves are read', () => {
      files = nativeSourceFiles();
      expect(files).toContain('skeleton/skeleton.tsx');
    });
    Then('none of them sets a background image', () => {
      const offenders = files.filter((file) =>
        /backgroundImage\s*[:=]/.test(readFileSync(join(COMPONENTS_DIR, file), 'utf8'))
      );
      expect(offenders).toEqual([]);
    });
  });
});
