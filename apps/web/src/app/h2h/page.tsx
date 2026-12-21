import type { Metadata } from 'next';

import { JsonLd } from '@/components/json-ld';
import { H2H_PAIR_HINT_SCRIPT } from '@/components/views/h2h-path-hint';
import { HeadToHeadView } from '@/components/views/head-to-head-view';
import { buildPageMetadata } from '@/lib/metadata';
import { buildBreadcrumbSchema } from '@/lib/structured-data';

const TITLE = 'Head to Head';
const DESCRIPTION =
  'Compare two FPL managers side by side: captain choice, differential picks, live points and projected score.';

export default function HeadToHeadPage() {
  return (
    <>
      <JsonLd
        nodes={[
          buildBreadcrumbSchema([
            { name: 'Home', path: '/' },
            { name: TITLE, path: '/h2h' },
          ]),
        ]}
      />
      <script dangerouslySetInnerHTML={{ __html: H2H_PAIR_HINT_SCRIPT }} />
      <HeadToHeadView />
    </>
  );
}

export function generateMetadata(): Metadata {
  return buildPageMetadata({ title: TITLE, description: DESCRIPTION, path: '/h2h' });
}
