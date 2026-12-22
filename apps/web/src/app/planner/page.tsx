import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { JsonLd } from '@/components/json-ld';
import { PlannerView } from '@/components/views/planner-view';
import { IS_PLANNER_ENABLED } from '@/lib/feature-flags';
import { buildPageMetadata } from '@/lib/metadata';
import { buildBreadcrumbSchema } from '@/lib/structured-data';

const TITLE = 'Transfer Planner';
const DESCRIPTION =
  'Plan transfers, chips and captain picks across upcoming gameweeks. Visualise FDR, fixture swings and squad value at a glance.';

export const metadata: Metadata = buildPageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: '/planner',
});

export default function PlannerPage() {
  if (!IS_PLANNER_ENABLED) redirect('/');
  return (
    <>
      <JsonLd
        nodes={[
          buildBreadcrumbSchema([
            { name: 'Home', path: '/' },
            { name: TITLE, path: '/planner' },
          ]),
        ]}
      />
      <PlannerView />
    </>
  );
}
