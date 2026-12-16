'use client';

import { useEffect, useMemo, useState } from 'react';

import { planner } from '@simplyfpl/features';
import type { PlannerGridCell } from '@simplyfpl/features/planner';
import { getPlanningGameweek } from '@simplyfpl/fpl-client';
import { t } from '@simplyfpl/i18n';
import {
  Button,
  Card,
  FNote,
  PageHeader,
  PageShell,
  PlannerGrid,
  SectionHeader,
  Text,
  XStack,
  YStack,
} from '@simplyfpl/ui';
import type { PlannerGwCell } from '@simplyfpl/ui';

import { useBootstrap, useEntryPicks, useFixtures } from '@/queries/fpl';

const { computePlannerGrid, plannerGameweekSpan } = planner;

const STORAGE_KEY = 'simplyfpl:lastEntryId';

export function PlannerView() {
  const [entryId, setEntryId] = useState<number | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    const id = saved ? Number(saved) : NaN;
    if (Number.isInteger(id) && id > 0) {
      setEntryId(id);
    }
    setIsHydrated(true);
  }, []);

  if (!isHydrated) {
    return (
      <PageShell>
        <PageHeader title={t('planner.title')} meta={t('common.loading')} />
      </PageShell>
    );
  }

  if (entryId === null) {
    return <NoTeamView />;
  }

  return <RealPlannerView entryId={entryId} />;
}

function usePlannerData(entryId: number) {
  const { data: bootstrap } = useBootstrap();
  const currentGw = useMemo(() => {
    if (!bootstrap) return null;
    const event =
      bootstrap.events.find((e) => e.is_current) ?? bootstrap.events.find((e) => e.is_next);
    return event?.id ?? null;
  }, [bootstrap]);
  // The squad comes from the latest gameweek FPL has picks for, but the
  // fixtures start at the next one: the current gameweek is in progress or
  // already finished, so its column is a fixture nobody can act on.
  const planningGw = useMemo(
    () => (bootstrap ? getPlanningGameweek(bootstrap) : null),
    [bootstrap]
  );
  const firstGw = planningGw ?? currentGw;
  const { data: picks, isLoading: isPicksLoading } = useEntryPicks(entryId, currentGw);
  const { data: fixtures, isLoading: isFixturesLoading } = useFixtures(null);

  const grid: PlannerGridCell[] = useMemo(() => {
    if (!bootstrap || !picks || !fixtures || currentGw === null) return [];
    return computePlannerGrid({
      picks,
      bootstrap,
      fixtures,
      startGameweek: planningGw ?? currentGw,
      count: 5,
    });
  }, [bootstrap, picks, fixtures, currentGw, planningGw]);

  const uiCells: PlannerGwCell[] = useMemo(
    () =>
      grid.map((cell) => ({
        label: cell.label,
        players: cell.players.map((p) => ({
          name: p.doubleGameweek ? `${p.name} ×2` : p.name,
          form: p.form,
          fdr: p.fdr,
        })),
      })),
    [grid]
  );

  const isLoading = isPicksLoading || isFixturesLoading || !bootstrap || currentGw === null;

  return { firstGw, uiCells, isLoading };
}

function RealPlannerView({ entryId }: { entryId: number }) {
  const { firstGw, uiCells, isLoading } = usePlannerData(entryId);

  const meta = isLoading
    ? t('common.loading')
    : t('planner.meta_xi', {
        startGw: firstGw ?? '—',
        endGw: plannerGameweekSpan(firstGw ?? 0, 5).last,
      });

  return (
    <PageShell>
      <PageHeader tone="stadium" title={t('planner.title')} meta={meta} />

      {isLoading || uiCells.length === 0 ? (
        <Card paddingHorizontal={20} paddingVertical={20} marginBottom={20}>
          <Text fontFamily="$body" fontSize={13} color="$colorSubtle">
            {isLoading ? t('planner.loading_body') : t('planner.no_fixture_data')}
          </Text>
        </Card>
      ) : (
        <PlannerGrid cells={uiCells} />
      )}

      <FNote>{t('planner.fnote')}</FNote>
    </PageShell>
  );
}

function NoTeamView() {
  return (
    <PageShell>
      <PageHeader title={t('planner.title')} meta={t('planner.meta_no_team')} />
      <Card paddingHorizontal={24} paddingVertical={24} marginBottom={20}>
        <SectionHeader title={t('planner.section_link_team')} />
        <YStack gap={10} marginTop={4}>
          <Text fontFamily="$body" fontSize={13} color="$colorMuted">
            {t('planner.link_body')}
          </Text>
          <XStack>
            <Button
              tone="primary"
              size="md"
              onPress={() => {
                window.location.href = '/';
              }}
            >
              {t('common.cta_enter_team_id')}
            </Button>
          </XStack>
        </YStack>
      </Card>
      <FNote>{t('planner.fnote')}</FNote>
    </PageShell>
  );
}
