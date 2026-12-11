import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import { SHIMMER as webShimmer } from './shimmer';
import { SHIMMER as nativeShimmer } from './shimmer.native';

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

describeFeature(feature, (f) => {
  f.Scenario('The native skeleton is a plain block', ({ When, Then }) => {
    let style: object = {};

    When('the native shimmer style is loaded', () => {
      style = nativeShimmer;
    });
    Then('it sets no background image', () => {
      expect(style).toEqual({});
    });
  });

  f.Scenario('The web skeleton keeps its shimmer', ({ When, Then }) => {
    let style: object = {};

    When('the web shimmer style is loaded', () => {
      style = webShimmer;
    });
    Then('it sets a gradient that moves', () => {
      expect(style).toMatchObject({
        backgroundImage: expect.stringContaining('linear-gradient'),
        animation: expect.stringContaining('sfShimmer'),
      });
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
