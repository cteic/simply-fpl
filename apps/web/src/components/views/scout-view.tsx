'use client';

import { deriveScoutEvents, getCurrentGameweek } from '@simplyfpl/fpl-client';
import { useTranslation } from '@simplyfpl/i18n';
import { Card, FNote, PageHeader, PageShell, SectionHeader, Text, YStack } from '@simplyfpl/ui';

import { useSavedEntryId } from '@/lib/saved-entry-id';
import { useBootstrap, useEntryPicks } from '@/queries/fpl';

import { ScoutRowList } from './scout-row-list';
import type { ScoutRowModel } from './scout-rows';
import { buildScoutRows } from './scout-rows';

interface ScoutInboxProps {
  isLoading: boolean;
  rows: ScoutRowModel[];
}

function ScoutInbox({ isLoading, rows }: ScoutInboxProps) {
  const { t } = useTranslation();
  return (
    <>
      <SectionHeader title={t('scout.section_inbox')} />
      <Card marginBottom={20}>
        {isLoading ? (
          <YStack paddingHorizontal={16} paddingVertical={28} alignItems="center">
            <Text fontFamily="$body" fontSize={12} color="$colorSubtle">
              {t('common.loading')}
            </Text>
          </YStack>
        ) : null}
        {!isLoading && rows.length === 0 ? (
          <YStack paddingHorizontal={16} paddingVertical={28} alignItems="center">
            <Text
              fontFamily="$body"
              fontSize={12}
              color="$colorSubtle"
              textAlign="center"
              maxWidth={420}
            >
              {t('scout.empty')}
            </Text>
          </YStack>
        ) : null}
        {!isLoading ? <ScoutRowList rows={rows} /> : null}
      </Card>
    </>
  );
}

function useScoutRows(entryId: number | null) {
  const { locale } = useTranslation();
  const { data: bootstrap, isLoading: isBootstrapLoading } = useBootstrap();
  const currentGw = bootstrap ? getCurrentGameweek(bootstrap) : null;
  const { data: picks, isLoading: isPicksLoading } = useEntryPicks(
    entryId ?? 0,
    entryId === null ? null : currentGw
  );

  const rows: ScoutRowModel[] =
    !bootstrap || !picks
      ? []
      : buildScoutRows(
          deriveScoutEvents(bootstrap, new Set(picks.picks.map((p) => p.element))),
          locale
        );

  const isLoading = isBootstrapLoading || (entryId !== null && isPicksLoading);
  return { rows, currentGw, isLoading };
}

export function ScoutView() {
  const { t } = useTranslation();
  const entryId = useSavedEntryId();
  const { rows, currentGw, isLoading } = useScoutRows(entryId);

  const meta =
    entryId !== null && currentGw !== null
      ? t('scout.meta', { gw: currentGw })
      : t('scout.meta_no_team');

  return (
    <PageShell>
      <PageHeader title={t('scout.title')} meta={meta} />

      {entryId === null ? (
        <Card paddingHorizontal={16} paddingVertical={28} alignItems="center" marginBottom={20}>
          <Text fontFamily="$body" fontSize={12} color="$colorSubtle" textAlign="center">
            {t('scout.link_body')}
          </Text>
        </Card>
      ) : (
        <ScoutInbox isLoading={isLoading} rows={rows} />
      )}

      <FNote>{t('scout.fnote')}</FNote>
    </PageShell>
  );
}
