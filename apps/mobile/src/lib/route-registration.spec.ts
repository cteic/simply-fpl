import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

// Expo Router 58 redirects a focused tab whose options are hidden (`href: null`)
// to the first visible tab. A screen opened by push or deep link, such as the
// rivals board, must therefore live in the root Stack, never as a hidden tab.

// Vitest runs with the package root as its working directory.
const APP_DIR = join(process.cwd(), 'src', 'app');
const TABS_DIR = join(APP_DIR, '(tabs)');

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

function declaredScreens(layoutFile: string, navigator: 'Stack' | 'Tabs'): string[] {
  const source = readFileSync(layoutFile, 'utf8');
  const pattern = new RegExp(`<${navigator}\\.Screen\\s+name="([^"]+)"`, 'g');
  return [...source.matchAll(pattern)].flatMap((match) => (match[1] ? [match[1]] : []));
}

const rootLayout = join(APP_DIR, '_layout.tsx');
const tabsLayout = join(TABS_DIR, '_layout.tsx');

describe('mobile route registration', () => {
  it('hides no tab with href: null, which Expo Router redirects to the first tab', () => {
    for (const layout of [rootLayout, tabsLayout]) {
      expect(readFileSync(layout, 'utf8'), layout).not.toMatch(/href:\s*null/);
    }
  });

  it('declares every route outside (tabs) as a root Stack screen', () => {
    const stackScreens = declaredScreens(rootLayout, 'Stack');
    const routes = routeFiles(APP_DIR)
      .filter((file) => !file.startsWith(TABS_DIR + sep))
      .map((file) => routeName(file, APP_DIR));

    expect(stackScreens).toContain('(tabs)');
    expect(routes).toContain('rivals/[leagueId]');
    for (const route of routes) {
      expect(stackScreens, route).toContain(route);
    }
  });

  it('declares every route inside (tabs) as a visible tab', () => {
    const tabScreens = declaredScreens(tabsLayout, 'Tabs');
    const routes = routeFiles(TABS_DIR).map((file) => routeName(file, TABS_DIR));

    expect(routes.length).toBeGreaterThan(0);
    expect(tabScreens.sort()).toEqual(routes.sort());
  });
});
