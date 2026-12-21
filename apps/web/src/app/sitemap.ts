import type { MetadataRoute } from 'next';

import { IS_PLANNER_ENABLED, IS_PRICES_ENABLED } from '@/lib/feature-flags';
import { SITE_URL } from '@/lib/site-url';

interface SitemapRoute {
  path: string;
  changeFrequency: 'daily' | 'weekly' | 'monthly';
  priority: number;
}

export interface SitemapFlags {
  isPricesEnabled: boolean;
  isPlannerEnabled: boolean;
}

/**
 * A page behind a build-time flag redirects to `/` while the flag is off, and
 * a sitemap must only list URLs that answer 200.
 */
export function listSitemapRoutes(flags: SitemapFlags): readonly SitemapRoute[] {
  const routes: (SitemapRoute | null)[] = [
    { path: '/', changeFrequency: 'daily', priority: 1 },
    { path: '/leagues', changeFrequency: 'daily', priority: 0.8 },
    flags.isPricesEnabled ? { path: '/prices', changeFrequency: 'daily', priority: 0.8 } : null,
    { path: '/h2h', changeFrequency: 'daily', priority: 0.7 },
    flags.isPlannerEnabled ? { path: '/planner', changeFrequency: 'weekly', priority: 0.6 } : null,
    { path: '/frank', changeFrequency: 'weekly', priority: 0.6 },
    { path: '/vs-livefpl', changeFrequency: 'weekly', priority: 0.5 },
    { path: '/privacy', changeFrequency: 'monthly', priority: 0.3 },
    { path: '/terms', changeFrequency: 'monthly', priority: 0.3 },
    { path: '/support', changeFrequency: 'monthly', priority: 0.3 },
  ];
  return routes.filter((route) => route !== null);
}

export const SITEMAP_ROUTES = listSitemapRoutes({
  isPricesEnabled: IS_PRICES_ENABLED,
  isPlannerEnabled: IS_PLANNER_ENABLED,
});

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return SITEMAP_ROUTES.map((route) => ({
    url: route.path === '/' ? `${SITE_URL}/` : `${SITE_URL}${route.path}`,
    lastModified: now,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));
}
