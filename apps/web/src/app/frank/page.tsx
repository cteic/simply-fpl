import type { Metadata } from 'next';

import { JsonLd } from '@/components/json-ld';
import { FrankView } from '@/components/views/frank-view';
import { buildPageMetadata } from '@/lib/metadata';
import { buildBreadcrumbSchema } from '@/lib/structured-data';

const TITLE = 'Frank, your AI FPL coach';
const DESCRIPTION =
  'Weekly AI-powered captain picks, transfer targets, and chip advice for your FPL team.';

export const metadata: Metadata = buildPageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: '/frank',
});

export default function FrankPage() {
  return (
    <>
      <JsonLd
        nodes={[
          buildBreadcrumbSchema([
            { name: 'Home', path: '/' },
            { name: 'Frank', path: '/frank' },
          ]),
        ]}
      />
      <FrankView />
    </>
  );
}
