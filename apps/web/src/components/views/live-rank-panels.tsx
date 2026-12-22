'use client';

import dynamic from 'next/dynamic';

import { t, useTranslation } from '@simplyfpl/i18n';
import {
  Button,
  Card,
  CohortTable,
  GameweekLog,
  LiveEventToast,
  NumberTicker,
  SectionHeader,
  SkeletonCohortTable,
  StatTile,
  Text,
  XStack,
  YStack,
} from '@simplyfpl/ui';

import {
  EVENT_LABEL_KEY,
  EVENT_TONE,
  eventDetail,
  eventPoints,
  gameweekLogItems,
} from './live-rank-copy';
import type { LiveRankTile } from './live-rank-tiles';
import type { LiveRankCohortModel, LiveRankModel } from './use-live-rank-model';

const LiveBattlePanel = dynamic(
  () => import('@simplyfpl/ui/live-battle-panel').then((m) => ({ default: m.LiveBattlePanel })),
  { ssr: false }
);

const STAT_GRID_STYLE: { display: 'grid'; gridTemplateColumns: string } = {
  display: 'grid',
  gridTemplateColumns: '1fr 1fr',
};

interface LiveRankEventToastsProps {
  toasts: LiveRankModel['toasts'];
}

export function LiveRankEventToasts({ toasts }: LiveRankEventToastsProps) {
  const { squadEvents, eventAlerts } = toasts;
  if (!(squadEvents.length > 0 || eventAlerts.offer)) return null;
  return (
    <YStack
      position="fixed"
      top={72}
      right={16}
      width={320}
      maxWidth="calc(100vw - 32px)"
      gap={8}
      zIndex={50}
      pointerEvents="none"
      aria-live="polite"
    >
      {squadEvents.map((event) => (
        <LiveEventToast
          key={event.id}
          kind={t(EVENT_LABEL_KEY[event.kind])}
          title={event.playerName}
          detail={eventDetail(event)}
          points={eventPoints(event)}
          tone={EVENT_TONE[event.kind]}
        />
      ))}
      {eventAlerts.offer ? (
        <Card pointerEvents="auto" data-testid="event-alerts-offer">
          <YStack gap={8} padding={12}>
            <Text fontSize={12} color="colorMuted">
              {t('live_event.alerts_offer')}
            </Text>
            <XStack gap={8}>
              <Button tone="primary" size="sm" onPress={eventAlerts.enable}>
                {t('live_event.alerts_enable')}
              </Button>
              <Button tone="ghost" size="sm" onPress={eventAlerts.dismiss}>
                {t('live_event.alerts_dismiss')}
              </Button>
            </XStack>
          </YStack>
        </Card>
      ) : null}
    </YStack>
  );
}

interface LiveRankStatTileProps {
  tile: LiveRankTile;
}

function LiveRankStatTileValue({ tile }: LiveRankStatTileProps) {
  if (tile.tick !== null) {
    return (
      <NumberTicker
        value={tile.tick}
        format={(n) => n.toLocaleString()}
        fontFamily="mono"
        fontSize={26}
        lineHeight="28px"
        fontWeight="400"
        color="color"
      />
    );
  }
  return (
    <Text fontFamily="mono" fontSize={26} lineHeight="28px" fontWeight="400" color="color">
      {tile.value}
    </Text>
  );
}

function LiveRankStatTile({ tile }: LiveRankStatTileProps) {
  return (
    <StatTile
      label={tile.label}
      tone={tile.tone}
      sub={tile.sub}
      pulseKey={tile.tick}
      value={<LiveRankStatTileValue tile={tile} />}
    >
      {tile.whatIfButton ? (
        <Text
          render="button"
          role="button"
          fontFamily="body"
          fontSize={9.5}
          fontWeight="600"
          color="brand hover:brandHover"
          cursor="pointer"
          marginTop={6}
          id="captain-what-if"
          data-testid="captain-what-if"
          onPress={tile.whatIfButton}
        >
          What if?
        </Text>
      ) : null}
    </StatTile>
  );
}

interface LiveRankStatTilesProps {
  tiles: LiveRankTile[];
}

export function LiveRankStatTiles({ tiles }: LiveRankStatTilesProps) {
  return (
    <XStack gap={10} style={STAT_GRID_STYLE}>
      {tiles.map((tile) => (
        <LiveRankStatTile key={tile.label} tile={tile} />
      ))}
    </XStack>
  );
}

interface LiveRankCohortCardProps {
  cohort: LiveRankCohortModel;
}

export function LiveRankCohortCard({ cohort }: LiveRankCohortCardProps) {
  const { shouldShowCohortLoading, cohortRows, cohortFallbackText } = cohort;
  const hasCohortData = cohortRows.length > 0;
  return (
    <Card paddingHorizontal={20} paddingVertical={16} gap={8} data-testid="cohort-comparison">
      <SectionHeader title={t('live_rank.cohort_section_title')} />
      {shouldShowCohortLoading && <SkeletonCohortTable />}
      {!shouldShowCohortLoading && hasCohortData && (
        <CohortTable
          rows={cohortRows}
          footer="Live cohort data refreshes every 60s · more breakdowns coming soon"
        />
      )}
      {!shouldShowCohortLoading && !hasCohortData && (
        <Text fontFamily="body" fontSize={12.5} color="colorMuted" lineHeight="18px">
          {cohortFallbackText}
        </Text>
      )}
    </Card>
  );
}

interface LiveRankGameweekLogProps {
  log: LiveRankModel['toasts']['squadLog'];
}

export function LiveRankGameweekLog({ log }: LiveRankGameweekLogProps) {
  const { locale } = useTranslation();
  return (
    <Card paddingHorizontal={20} paddingVertical={16} gap={4} data-testid="match-day-log">
      <SectionHeader title={t('live_log.title')} />
      <GameweekLog items={gameweekLogItems(log, locale)} emptyText={t('live_log.empty')} />
    </Card>
  );
}

interface LiveRankBattleProps {
  battle: LiveRankModel['battle'];
}

export function LiveRankBattle({ battle }: LiveRankBattleProps) {
  if (!(battle && battle.isLive && (battle.gains.length > 0 || battle.losses.length > 0))) {
    return null;
  }
  return (
    <YStack marginBottom={16}>
      <LiveBattlePanel
        gains={battle.gains.map((p) => ({
          id: p.elementId,
          name: p.name,
          teamShort: p.teamShort,
          points: p.livePoints,
          rankImpact: p.rankImpact,
        }))}
        losses={battle.losses.map((p) => ({
          id: p.elementId,
          name: p.name,
          teamShort: p.teamShort,
          points: p.livePoints,
          rankImpact: p.rankImpact,
        }))}
        totalImpact={battle.totalImpact}
      />
    </YStack>
  );
}

export function LiveRankFooterLinks() {
  return (
    <XStack marginTop={4} marginBottom={8} justifyContent="center" gap={10}>
      <Text fontFamily="body" fontSize={12} color="colorSubtle">
        Not your team?{' '}
        <Text render={<a href="/?change=1" />} color="color" fontSize={12} fontFamily="body">
          Search again →
        </Text>
      </Text>
      <Text fontFamily="body" fontSize={12} color="colorSubtle">
        ·{' '}
        <Text render={<a href="/?clear=1" />} color="color" fontSize={12} fontFamily="body">
          Deselect team
        </Text>
      </Text>
    </XStack>
  );
}
