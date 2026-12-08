import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { ScoutView } from '@/components/views/scout-view';
import { IS_SCOUT_ENABLED } from '@/lib/feature-flags';

const TITLE = 'Scout';
const DESCRIPTION =
  'Frank watches your FPL squad and flags injuries, suspensions and predicted price moves the moment they matter.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/scout' },
  openGraph: { url: '/scout', type: 'website', title: TITLE, description: DESCRIPTION },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESCRIPTION },
};

export default function ScoutPage() {
  if (!IS_SCOUT_ENABLED) redirect('/');
  return <ScoutView />;
}
