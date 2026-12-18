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

function componentSources(dir: string): Source[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return componentSources(path);
    if (!entry.name.endsWith('.tsx')) return [];
    return [{ path, text: readFileSync(path, 'utf8') }];
  });
}

function webSources(dir: string): Source[] {
  return componentSources(dir).filter(({ path }) => !path.endsWith('.native.tsx'));
}

function offendersOf(sources: Source[], pattern: RegExp): string[] {
  return sources
    .filter(({ text }) => pattern.test(text))
    .map(({ path }) => path.slice(COMPONENTS_DIR.length + 1));
}

const mediaKeys = Object.keys(config.media).join('|');

describeFeature(feature, (f) => {
  f.Scenario('No styled component sets a media-only flex direction', ({ Given, Then }) => {
    let sources: Source[] = [];
    Given('the web component sources in packages/ui', () => {
      sources = webSources(COMPONENTS_DIR);
      expect(sources.length).toBeGreaterThan(0);
    });
    Then('no styled() definition sets flexDirection to a media-only value', () => {
      const mediaOnly = new RegExp(`flexDirection:\\s*'(${mediaKeys}):`);
      expect(offendersOf(sources, mediaOnly)).toEqual([]);
    });
  });

  f.Scenario('No component prop sets a media-only flex direction', ({ Given, Then }) => {
    let sources: Source[] = [];
    Given('every component source in packages/ui, web and native', () => {
      sources = componentSources(COMPONENTS_DIR);
      expect(sources.some(({ path }) => path.endsWith('.native.tsx'))).toBe(true);
    });
    Then('no flexDirection prop or style value names only a media query', () => {
      // flexDirection="sm:column", flexDirection={'sm:column'} and
      // flexDirection: 'sm:column' in a style object or a native styled().
      const mediaOnly = new RegExp(`flexDirection(=\\{?|:\\s*)['"](${mediaKeys}):`);
      expect(offendersOf(sources, mediaOnly)).toEqual([]);
    });
  });
});
