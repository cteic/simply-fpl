import { describe, expect, it } from 'vitest';

import { SAVED_ENTRY_ID_KEY } from '@/lib/saved-entry-key';

import { HERO_IMAGE } from './hero-image';
import {
  SAVED_ENTRY_HINT_ATTRIBUTE,
  SAVED_ENTRY_HINT_SCRIPT,
  SAVED_ENTRY_PRELOAD_PATHS,
} from './saved-entry-hint';

interface HintResult {
  isMarked: boolean;
  links: Record<string, string>[];
}

function runHintFully(search: string, stored: string | null): HintResult {
  const attributes = new Set<string>();
  const links: Record<string, string>[] = [];
  const store = new Map<string, string>();
  if (stored !== null) store.set(SAVED_ENTRY_ID_KEY, stored);
  const run = new Function('location', 'localStorage', 'document', SAVED_ENTRY_HINT_SCRIPT);
  run(
    { search },
    { getItem: (key: string) => store.get(key) ?? null },
    {
      documentElement: { setAttribute: (name: string) => attributes.add(name) },
      createElement: () => {
        const link: Record<string, string> = {};
        return {
          setAttribute: (name: string, value: string) => {
            link[name] = value;
          },
          link,
        };
      },
      head: {
        appendChild: (element: { link: Record<string, string> }) => links.push(element.link),
      },
    }
  );
  return { isMarked: attributes.has(SAVED_ENTRY_HINT_ATTRIBUTE), links };
}

function runHint(search: string, stored: string | null): boolean {
  return runHintFully(search, stored).isMarked;
}

describe('saved-entry hint script', () => {
  it('marks the page when a valid team is saved', () => {
    expect(runHint('', '90000995')).toBe(true);
  });

  it('leaves first-time visitors alone so the hero paints', () => {
    expect(runHint('', null)).toBe(false);
  });

  it('ignores a saved value that is not a positive integer', () => {
    expect(runHint('', 'abc')).toBe(false);
    expect(runHint('', '-4')).toBe(false);
  });

  it('shows the hero when the URL asks to change or clear the team', () => {
    expect(runHint('?change=1', '90000995')).toBe(false);
    expect(runHint('?clear=1', '90000995')).toBe(false);
  });

  it('does not throw when storage is unavailable', () => {
    const run = new Function('location', 'localStorage', 'document', SAVED_ENTRY_HINT_SCRIPT);
    expect(() =>
      run(
        { search: '' },
        {
          getItem: () => {
            throw new Error('denied');
          },
        },
        {}
      )
    ).not.toThrow();
  });
  it('starts the dashboard requests for a returning visitor', () => {
    const { links } = runHintFully('', '90000995');
    expect(links).toHaveLength(SAVED_ENTRY_PRELOAD_PATHS.length);
    for (const link of links) {
      expect(link).toMatchObject({ rel: 'preload', as: 'fetch', crossorigin: 'anonymous' });
    }
    const hrefs = links.map((link) => link['href']);
    expect(hrefs).toContain('http://localhost:8787/snapshot/entry/90000995');
    expect(hrefs).toContain('http://localhost:8787/fpl/entry/90000995/history/');
    expect(hrefs).toContain('http://localhost:8787/fpl/bootstrap-static-slim');
  });

  it('keeps the hero photograph away from a returning visitor', () => {
    const { links } = runHintFully('', '90000995');
    expect(links.some((link) => link['as'] === 'image')).toBe(false);
  });

  it('preloads only the hero photograph for a first-time visitor', () => {
    for (const result of [runHintFully('', null), runHintFully('?change=1', '90000995')]) {
      expect(result.links).toEqual([
        {
          rel: 'preload',
          as: 'image',
          imagesrcset: HERO_IMAGE.srcSet,
          imagesizes: HERO_IMAGE.sizes,
          fetchpriority: 'high',
        },
      ]);
    }
  });
});
