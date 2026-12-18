import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import { config } from '../../tamagui.config';

const feature = await loadFeature('./src/theme/responsive-direction.feature');

const COMPONENTS_DIR = join(__dirname, '..', 'components');

interface Source {
  path: string;
  text: string;
}

function webSources(dir: string): Source[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return webSources(path);
    if (!entry.name.endsWith('.tsx') || entry.name.endsWith('.native.tsx')) return [];
    return [{ path, text: readFileSync(path, 'utf8') }];
  });
}

describeFeature(feature, (f) => {
  f.Scenario('No styled component sets a media-only flex direction', ({ Given, Then }) => {
    let sources: Source[] = [];
    Given('the web component sources in packages/ui', () => {
      sources = webSources(COMPONENTS_DIR);
      expect(sources.length).toBeGreaterThan(0);
    });
    Then('no styled() definition sets flexDirection to a media-only value', () => {
      const mediaKeys = Object.keys(config.media).join('|');
      const mediaOnly = new RegExp(`flexDirection:\\s*'(${mediaKeys}):`);
      const offenders = sources
        .filter(({ text }) => mediaOnly.test(text))
        .map(({ path }) => path.slice(COMPONENTS_DIR.length + 1));
      expect(offenders).toEqual([]);
    });
  });
});
