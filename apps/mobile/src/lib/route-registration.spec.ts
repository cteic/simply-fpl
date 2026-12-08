import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

import { ROOT_ANCHOR, STACK_ROUTES, VISIBLE_TABS } from './app-routes';

// Expo Router 58 redirects a focused tab whose options are hidden (`href: null`)
// to the first visible tab. A screen opened by push or deep link, such as the
// rivals board, must therefore live in the root Stack, never as a hidden tab.
// These checks keep the route tables in step with the files on disk. The
// navigation itself is covered on a device by .maestro/rivals-navigation.yaml.

// Vitest runs with the package root as its working directory.
const APP_DIR = join(process.cwd(), 'src', 'app');
const TABS_DIR = join(APP_DIR, '(tabs)');
const LAYOUTS = [join(APP_DIR, '_layout.tsx'), join(TABS_DIR, '_layout.tsx')];

function routeFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return routeFiles(path);
    if (!entry.name.endsWith('.tsx') || entry.name === '_layout.tsx') return [];
    return [path];
  });
}

function routeName(file: string, root: string): string {
  return relative(root, file)
    .replace(/\.tsx$/, '')
    .split(sep)
    .join('/');
}

function sorted(names: string[]): string[] {
  return [...names].sort();
}

describe('mobile route registration', () => {
  it('hides no tab with href: null, which Expo Router redirects to the first tab', () => {
    for (const layout of LAYOUTS) {
      expect(readFileSync(layout, 'utf8'), layout).not.toMatch(/href:\s*null/);
    }
  });

  it('registers every route outside (tabs) on the root Stack', () => {
    const routes = routeFiles(APP_DIR)
      .filter((file) => !file.startsWith(TABS_DIR + sep))
      .map((file) => routeName(file, APP_DIR));

    expect(routes).toContain('rivals/[leagueId]');
    expect(sorted(STACK_ROUTES.map((route) => route.name))).toEqual(sorted(routes));
  });

  it('registers every route inside (tabs) as a visible tab', () => {
    const routes = routeFiles(TABS_DIR).map((file) => routeName(file, TABS_DIR));

    expect(routes.length).toBeGreaterThan(0);
    expect(sorted(VISIBLE_TABS.map((tab) => tab.name))).toEqual(sorted(routes));
  });

  it('anchors the root Stack on the tabs group, so a cold deep link can go back', () => {
    expect(join(APP_DIR, ROOT_ANCHOR)).toBe(TABS_DIR);
    expect(routeFiles(TABS_DIR)).not.toHaveLength(0);
  });
});
