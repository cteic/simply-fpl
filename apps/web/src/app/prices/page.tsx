import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { JsonLd } from '@/components/json-ld';
import { PricesView } from '@/components/views/prices-view';
import { IS_PRICES_ENABLED } from '@/lib/feature-flags';
import { buildPageMetadata } from '@/lib/metadata';
import { buildBreadcrumbSchema, buildPriceChangesDatasetSchema } from '@/lib/structured-data';

const TITLE = 'Price Changes';
const DESCRIPTION =
  'Predicted FPL price rises and falls based on live transfer activity. Stay ahead of every value move before deadline.';

export const metadata: Metadata = buildPageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: '/prices',
});

export default function PricesPage() {
  if (!IS_PRICES_ENABLED) redirect('/');
  return (
    <>
      <JsonLd
        nodes={[
          buildPriceChangesDatasetSchema(new Date()),
          buildBreadcrumbSchema([
            { name: 'Home', path: '/' },
            { name: TITLE, path: '/prices' },
          ]),
        ]}
      />
      <PricesView />
    </>
  );
}
