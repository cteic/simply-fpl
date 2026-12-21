import type { Metadata } from 'next';

import { JsonLd } from '@/components/json-ld';
import { SupportView } from '@/components/views/support-view';
import { SUPPORT_FAQ_SECTIONS } from '@/content/legal/support';
import { buildFaqPageSchema } from '@/lib/structured-data';

const TITLE = 'Support';
const DESCRIPTION =
  'Get help with SimplyFPL: contact details and answers about live rank, mini-leagues, subscriptions and account deletion.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/support' },
};

export default function SupportPage() {
  return (
    <>
      <JsonLd nodes={[buildFaqPageSchema(SUPPORT_FAQ_SECTIONS)]} />
      <SupportView />
    </>
  );
}
