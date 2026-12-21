import { describe, expect, it } from 'vitest';

import { SITEMAP_ROUTES } from '@/app/sitemap';

import { FOOTER_LINKS } from './footer-links';

describe('footer links', () => {
  it('link every always-on public page, so none is reachable only from the sitemap', () => {
    const hrefs = FOOTER_LINKS.map((link) => link.href);
    for (const path of [
      '/leagues',
      '/h2h',
      '/frank',
      '/vs-livefpl',
      '/privacy',
      '/terms',
      '/support',
    ]) {
      expect(hrefs).toContain(path);
    }
  });

  it('only point at routes the sitemap also lists', () => {
    const sitemapPaths = SITEMAP_ROUTES.map((route) => route.path);
    for (const link of FOOTER_LINKS) {
      expect(sitemapPaths).toContain(link.href);
    }
  });

  it('give every link exactly one label source', () => {
    for (const link of FOOTER_LINKS) {
      expect(Boolean(link.labelKey) !== Boolean(link.label)).toBe(true);
    }
  });
});
