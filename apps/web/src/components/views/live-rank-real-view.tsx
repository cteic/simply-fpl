'use client';

import dynamic from 'next/dynamic';
import { useParams } from 'next/navigation';

import { useThemeName } from 'tamagui';

import { ads } from '@simplyfpl/features';
import { t } from '@simplyfpl/i18n';
import {
  AdSlot,
  Card,
  FNote,
  PageHeader,
  PageShell,
  SkeletonLiveRank,
  Text,
  XStack,
  YStack,
} from '@simplyfpl/ui';

import { IS_MATCH_DAY_LOG_ENABLED } from '@/lib/feature-flags';

import { parseEntryIdParam } from './live-rank-copy';
import { LiveRankHero } from './live-rank-hero';
import {
  LiveRankBattle,
  LiveRankCohortCard,
  LiveRankEventToasts,
  LiveRankFooterLinks,
  LiveRankGameweekLog,
  LiveRankStatTiles,
} from './live-rank-panels';
import type { LiveRankDataOverride } from './live-rank-types';
import { useLiveRankModel } from './use-live-rank-model';
import type { LiveRankModel } from './use-live-rank-model';

const LivePitchColumn = dynamic(
  () => import('./live-pitch-column').then((m) => m.LivePitchColumn),
  {
    ssr: false,
    loading: () => (
      <Card>
        <YStack minHeight={540} />
      </Card>
    ),
  }
);

interface LiveRankRealViewProps {
  entryId?: number;
  dataOverride?: LiveRankDataOverride;
}

export function LiveRankRealView({
  entryId: entryIdProp,
  dataOverride,
}: LiveRankRealViewProps = {}) {
  const params = useParams();
  const entryId = entryIdProp ?? parseEntryIdParam(params?.entryId);

  if (entryId === null || entryId === undefined) {
    return (
      <PageShell>
        <PageHeader title={t('live_rank.title')} meta={t('live_rank.no_team_meta')} />
        <Text fontFamily="body" fontSize={13} color="colorMuted">
          Enter your FPL team ID on the home page to see your live rank.
        </Text>
      </PageShell>
    );
  }

  if (dataOverride) {
    return <LiveRankInner entryId={entryId} dataOverride={dataOverride} />;
  }
  return <LiveRankInner entryId={entryId} />;
}

interface InnerProps {
  entryId: number;
  dataOverride?: LiveRankDataOverride;
}

function LiveRankErrorShell() {
  return (
    <PageShell>
      <PageHeader title={t('live_rank.title')} meta={t('live_rank.error_meta')} />
      <Text fontFamily="body" fontSize={12} color="colorMuted">
        Check the team ID and try again.
      </Text>
    </PageShell>
  );
}

interface LiveRankNoPicksShellProps {
  teamName: string;
  currentGw: number | null;
}

function LiveRankNoPicksShell({ teamName, currentGw }: LiveRankNoPicksShellProps) {
  return (
    <PageShell>
      <PageHeader title={t('live_rank.title')} meta={`${teamName} · GW${currentGw ?? '—'}`} />
      <YStack gap={10}>
        <Text fontFamily="body" fontSize={14} fontWeight="500" color="color">
          No picks yet for this gameweek
        </Text>
        <Text fontFamily="body" fontSize={12.5} color="colorMuted">
          Your team and live rank will appear here once your squad is confirmed for the gameweek.
          Check back after the deadline.
        </Text>
      </YStack>
    </PageShell>
  );
}

interface LiveRankLayoutProps {
  model: LiveRankModel;
  isAdFree: boolean;
}

function LiveRankLayout({ model, isAdFree }: LiveRankLayoutProps) {
  const isPitchFirst = useThemeName() === 'touchline';
  const pitch = (
    <YStack flexGrow="1 md:0" flexShrink={1} flexBasis="0px md:auto" minWidth={0} width="md:100%">
      <LivePitchColumn {...model.pitchProps} score={model.score} />
    </YStack>
  );
  return (
    <PageShell>
      <LiveRankEventToasts toasts={model.toasts} />
      <XStack gap={16} alignItems="flex-start" marginBottom={16} flexDirection="row md:column">
        {isPitchFirst ? pitch : null}
        <YStack
          flexGrow="1.2 md:0"
          flexShrink={1}
          flexBasis="0px md:auto"
          minWidth={0}
          gap={16}
          width="md:100%"
        >
          <LiveRankHero hero={model.hero} />

          <AdSlot placement="rank-inline" minHeight={250} adFree={isAdFree} />

          <LiveRankStatTiles tiles={model.tiles} />

          <LiveRankCohortCard cohort={model.cohort} />

          {IS_MATCH_DAY_LOG_ENABLED && <LiveRankGameweekLog log={model.toasts.squadLog} />}
        </YStack>

        {isPitchFirst ? null : pitch}
      </XStack>

      <LiveRankBattle battle={model.battle} />

      <LiveRankFooterLinks />

      <FNote>
        Data via Fantasy Premier League API · Live values refresh every 60s while gameweeks are
        active.
      </FNote>
    </PageShell>
  );
}

function LiveRankInner({ entryId, dataOverride }: InnerProps) {
  const isAdFree = ads.useAdFree();
  const model = useLiveRankModel(entryId, dataOverride);

  if (model.isSnapshotError) {
    return <LiveRankErrorShell />;
  }

  if (model.hasNoPicksYet) {
    return <LiveRankNoPicksShell teamName={model.teamName} currentGw={model.currentGw} />;
  }

  if (model.isSnapshotLoading) {
    return (
      <PageShell>
        <SkeletonLiveRank />
      </PageShell>
    );
  }

  return <LiveRankLayout model={model} isAdFree={isAdFree} />;
}
