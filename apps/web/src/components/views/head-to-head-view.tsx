'use client';

import { useEffect, useState } from 'react';

import dynamic from 'next/dynamic';

import { t } from '@simplyfpl/i18n';
import { PageHeader, PageShell, Text, YStack } from '@simplyfpl/ui';

const HeadToHeadInner = dynamic(() => import('./head-to-head-inner'), {
  ssr: false,
  loading: () => (
    <PageShell>
      <PageHeader title={t('h2h.title')} meta={t('common.loading')} />
    </PageShell>
  ),
});

function parseId(value: string): number | null {
  const parsed = parseInt(value, 10);
  if (Number.isNaN(parsed) || parsed <= 0) return null;
  return parsed;
}

interface H2hIds {
  yourEntryId: number;
  theirEntryId: number;
}

const H2H_PATH = /^\/h2h\/([^/]+)\/([^/]+)\/?$/;

function readIdsFromLocation(): H2hIds | null {
  if (typeof window === 'undefined') return null;
  const match = H2H_PATH.exec(window.location.pathname);
  if (!match) return null;
  const a = parseId(match[1] ?? '');
  const b = parseId(match[2] ?? '');
  if (a === null || b === null || a === b) return null;
  return { yourEntryId: a, theirEntryId: b };
}

export function HeadToHeadView() {
  const [ids, setIds] = useState<H2hIds | null>(null);

  useEffect(() => {
    setIds(readIdsFromLocation());
  }, []);

  if (ids !== null) {
    return <HeadToHeadInner yourEntryId={ids.yourEntryId} theirEntryId={ids.theirEntryId} />;
  }

  // One static page serves both the invalid-URL state and the `/h2h/<a>/<b>`
  // shell, because the middleware rewrites the pair path onto it. The server
  // cannot tell which applies, so it renders both and the hint script's
  // attribute picks one through CSS before either is parsed.
  //
  // Both branches stay in the tree for as long as no pair resolves, so an
  // invalid URL hydrates into the identical DOM. Swapping the tree here would
  // tear down the paragraph below and rebuild it, and Chrome records that as a
  // fresh largest-contentful-paint candidate at hydration time: the text was
  // on screen at 2.1 s and still reported an LCP of 5.6 s.
  return (
    <PageShell>
      <YStack data-h2h-branch="invalid">
        <PageHeader title={t('h2h.title')} meta={t('h2h.meta_invalid')} />
        <Text fontFamily="body" fontSize={13} color="colorMuted">
          {t('h2h.invalid_body')}
        </Text>
      </YStack>
      <YStack data-h2h-branch="pair">
        <PageHeader
          title={
            <Text
              render="p"
              fontFamily="body"
              fontSize="13"
              fontWeight="600"
              letterSpacing="2"
              color="color"
            >
              {t('h2h.title')}
            </Text>
          }
          meta={t('common.loading')}
        />
      </YStack>
    </PageShell>
  );
}
