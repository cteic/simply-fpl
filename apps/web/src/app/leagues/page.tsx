import type { Metadata } from 'next';

import { JsonLd } from '@/components/json-ld';
import { LeaguesShowcase } from '@/components/views/leagues-showcase';
import { buildPageMetadata } from '@/lib/metadata';
import { buildBreadcrumbSchema } from '@/lib/structured-data';

const TITLE = 'My Leagues';
const DESCRIPTION =
  'Live mini-league standings for your FPL team. Switch between your leagues and jump into a head-to-head.';

export const metadata: Metadata = buildPageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: '/leagues',
});

export default function LeaguesPage() {
  return (
    <>
      <JsonLd
        nodes={[
          buildBreadcrumbSchema([
            { name: 'Home', path: '/' },
            { name: TITLE, path: '/leagues' },
          ]),
        ]}
      />
      <LeaguesShowcase />
    </>
  );
}
