import type { Metadata } from 'next';

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { buildRootRobots, DEFAULT_SOCIAL_IMAGE, rootMetadata } from '@/lib/metadata';

import { metadata as brandMetadata } from './brand/page';
import { metadata as frankMetadata } from './frank/page';
import { generateMetadata as h2hMetadata } from './h2h/page';
import { metadata as leaguesMetadata } from './leagues/page';
import { metadata as loginMetadata } from './login/page';
import { metadata as homeMetadata } from './page';
import { metadata as plannerMetadata } from './planner/page';
import { metadata as pricesMetadata } from './prices/page';
import { metadata as privacyMetadata } from './privacy/page';
import { metadata as replayMetadata } from './replay/page';
import { generateMetadata as rivalsMetadata } from './rivals/[leagueId]/page';
import { metadata as settingsMetadata } from './settings/page';
import sitemap, { listSitemapRoutes, SITEMAP_ROUTES } from './sitemap';
import { metadata as supportMetadata } from './support/page';
import { metadata as termsMetadata } from './terms/page';
import { metadata as upgradeMetadata } from './upgrade/page';
import { metadata as vsLivefplMetadata } from './vs-livefpl/page';

describe('root layout metadata', () => {
  it('declares twitter, openGraph and a canonical alternate', () => {
    expect(rootMetadata.twitter).toMatchObject({ card: 'summary_large_image' });
    expect(rootMetadata.openGraph).toMatchObject({ type: 'website' });
    expect(rootMetadata.metadataBase).toBeInstanceOf(URL);
  });

  it('does not declare a canonical, so pages cannot inherit the homepage URL', () => {
    expect(rootMetadata.alternates?.canonical).toBeUndefined();
  });

  it('only allows indexing on the production domain', () => {
    expect(buildRootRobots(true)).toEqual({ index: true, follow: true });
    expect(buildRootRobots(false)).toEqual({ index: false, follow: false });
  });
});

function canonicalOf(pageMetadata: Metadata): string {
  return String(pageMetadata.alternates?.canonical);
}

describe('per-page canonicals', () => {
  const selfReferencing: [string, string][] = [
    ['/', canonicalOf(homeMetadata)],
    ['/leagues', canonicalOf(leaguesMetadata)],
    ['/prices', canonicalOf(pricesMetadata)],
    ['/planner', canonicalOf(plannerMetadata)],
    ['/frank', canonicalOf(frankMetadata)],
    ['/h2h', canonicalOf(h2hMetadata())],
    ['/vs-livefpl', canonicalOf(vsLivefplMetadata)],
    ['/replay', canonicalOf(replayMetadata)],
    ['/login', canonicalOf(loginMetadata)],
    ['/settings', canonicalOf(settingsMetadata)],
    ['/upgrade', canonicalOf(upgradeMetadata)],
    ['/privacy', canonicalOf(privacyMetadata)],
    ['/terms', canonicalOf(termsMetadata)],
    ['/support', canonicalOf(supportMetadata)],
  ];

  it.each(selfReferencing)('%s canonicalises to itself', (route, canonical) => {
    expect(canonical).toBe(route);
  });
});

describe('non-public pages', () => {
  it('are marked noindex', () => {
    expect(brandMetadata.robots).toMatchObject({ index: false, follow: false });
    expect(settingsMetadata.robots).toMatchObject({ index: false, follow: false });
    expect(upgradeMetadata.robots).toMatchObject({ index: false, follow: false });
    expect(loginMetadata.robots).toMatchObject({ index: false, follow: false });
    expect(replayMetadata.robots).toMatchObject({ index: false, follow: false });
    expect(rivalsMetadata().robots).toMatchObject({ index: false, follow: false });
  });
});

describe('home page metadata', () => {
  it('returns the expected shape for /', () => {
    expect(typeof homeMetadata.title).toBe('string');
    const title = homeMetadata.title as string;
    const description = homeMetadata.description ?? '';
    expect(title.length).toBeGreaterThan(0);
    expect(title.length).toBeLessThanOrEqual(60);
    expect(description.length).toBeGreaterThan(0);
    expect(description.length).toBeLessThanOrEqual(160);
    expect(homeMetadata.alternates).toMatchObject({ canonical: '/' });
    expect(homeMetadata.twitter).toMatchObject({ card: 'summary_large_image' });
    expect(homeMetadata.openGraph).toMatchObject({ url: '/', type: 'website' });
  });
});

describe('public page metadata', () => {
  const publicPages: [string, Metadata][] = [
    ['/', homeMetadata],
    ['/leagues', leaguesMetadata],
    ['/h2h', h2hMetadata()],
    ['/frank', frankMetadata],
    ['/vs-livefpl', vsLivefplMetadata],
    ['/privacy', privacyMetadata],
    ['/terms', termsMetadata],
    ['/support', supportMetadata],
  ];

  it.each(publicPages)('%s has a description that fits a search result', (_route, page) => {
    const description = page.description ?? '';
    expect(description.length).toBeGreaterThan(50);
    expect(description.length).toBeLessThanOrEqual(160);
  });

  it.each(publicPages)('%s uses no em dash in its title or description', (_route, page) => {
    expect(JSON.stringify([page.title, page.description])).not.toContain('\u2014');
  });

  it('gives every page a distinct description', () => {
    const descriptions = publicPages.map(([, page]) => page.description);
    expect(new Set(descriptions).size).toBe(descriptions.length);
  });

  it.each([
    ['/leagues', leaguesMetadata],
    ['/h2h', h2hMetadata()],
    ['/frank', frankMetadata],
  ])('%s keeps a 1200x630 social image when it overrides openGraph', (_route, page) => {
    expect(page.openGraph).toMatchObject({ images: [DEFAULT_SOCIAL_IMAGE] });
    expect(page.twitter).toMatchObject({ images: [DEFAULT_SOCIAL_IMAGE] });
    expect(DEFAULT_SOCIAL_IMAGE).toMatchObject({ width: 1200, height: 630 });
  });
});

describe('sitemap', () => {
  const paths = SITEMAP_ROUTES.map((route) => route.path);

  it('lists every indexable public route', () => {
    expect(paths).toEqual(
      expect.arrayContaining([
        '/',
        '/leagues',
        '/h2h',
        '/vs-livefpl',
        '/frank',
        '/privacy',
        '/terms',
        '/support',
      ])
    );
  });

  it('lists a flagged page only while its flag is on, because it redirects otherwise', () => {
    const off = listSitemapRoutes({ isPricesEnabled: false, isPlannerEnabled: false });
    const on = listSitemapRoutes({ isPricesEnabled: true, isPlannerEnabled: true });
    expect(off.map((route) => route.path)).not.toContain('/prices');
    expect(off.map((route) => route.path)).not.toContain('/planner');
    expect(on.map((route) => route.path)).toEqual(expect.arrayContaining(['/prices', '/planner']));
  });

  it('keeps llms.txt to pages that are live with every flag off', () => {
    const live = listSitemapRoutes({ isPricesEnabled: false, isPlannerEnabled: false }).map(
      (route) => route.path
    );
    const llms = readFileSync(new URL('../../public/llms.txt', import.meta.url), 'utf8');
    const linked = [...llms.matchAll(/\]\(https:\/\/simplyfpl\.com([^)]*)\)/g)].map(
      (match) => match[1] || '/'
    );
    expect(linked.length).toBeGreaterThan(0);
    for (const path of linked) {
      expect([...live, '/mcp', '/sitemap.xml']).toContain(path);
    }
    expect(llms).not.toContain('\u2014');
    expect(llms).not.toMatch(/Pro tier|\u20ac/);
    expect(llms).not.toMatch(/price (changes|predict)/i);
  });

  it('excludes private, internal and noindex routes', () => {
    for (const excluded of [
      '/login',
      '/settings',
      '/upgrade',
      '/brand',
      '/replay',
      '/admin/frank',
    ]) {
      expect(paths).not.toContain(excluded);
    }
  });

  it('emits absolute URLs with a lastModified date', () => {
    for (const entry of sitemap()) {
      expect(entry.url).toMatch(/^https?:\/\//);
      expect(entry.lastModified).toBeInstanceOf(Date);
    }
  });
});

describe('og image config', () => {
  it('exports a 1200x630 OG_SIZE and image/png content type', async () => {
    const mod = await import('./og/og-config');
    expect(mod.OG_SIZE).toEqual({ width: 1200, height: 630 });
    expect(mod.OG_CONTENT_TYPE).toBe('image/png');
  });
});
