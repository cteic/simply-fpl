'use client';

import { formatNumber, formatOrdinal, useTranslation } from '@simplyfpl/i18n';
import type { FplEntryLeague, LiveSquadEvent } from '@simplyfpl/types';
import { Text, touchline, TouchlineFrank, XStack, YStack } from '@simplyfpl/ui';

import type { LivePitchPlayer } from './live-pitch';
import { EVENT_LABEL_KEY, eventPoints } from './live-rank-copy';
import type { LiveRankHeroModel } from './use-live-rank-model';

export interface TouchlineScoreProps {
  hero: Pick<
    LiveRankHeroModel,
    'isSettled' | 'heroRank' | 'movementLabel' | 'shouldShowPostSubs' | 'currentGw'
  >;
  points: number | null;
  leagues: FplEntryLeague[] | undefined;
  latest: LiveSquadEvent | undefined;
}

function TouchlineRank({ hero }: Pick<TouchlineScoreProps, 'hero'>) {
  const { t, locale } = useTranslation();
  return (
    <YStack
      flex={1}
      minWidth={0}
      gap={2}
      borderLeftWidth={1}
      borderColor={touchline.slate}
      paddingLeft={10}
    >
      <Text fontSize={12} fontWeight="700" color={touchline.pale}>
        {hero.isSettled ? t('shared.rank') : t('touchline.rank')}
        {hero.shouldShowPostSubs ? ' · ' + t('live_rank.subs_post_label') : ''}
      </Text>
      <XStack gap={5} flexWrap="wrap" alignItems="center">
        <Text fontSize={21} fontFamily="mono" color={touchline.cream}>
          {hero.heroRank === null ? '—' : formatNumber(hero.heroRank, locale)}
        </Text>
        {hero.movementLabel ? (
          <Text
            fontSize={12}
            fontFamily="mono"
            color={hero.movementLabel.startsWith('↓') ? touchline.paper : touchline.mint}
          >
            {hero.movementLabel}
          </Text>
        ) : null}
      </XStack>
    </YStack>
  );
}

export function TouchlineScore({ hero, points, leagues }: TouchlineScoreProps) {
  const { t, locale } = useTranslation();
  // The league link opens the first tab of /leagues. Don't guess a place
  // from the overall estimate or a partial table.
  const league = leagues?.find((item) => item.league_type !== 's');
  const rank = league?.entry_rank;
  return (
    <XStack
      backgroundColor={touchline.night}
      paddingHorizontal={12}
      paddingVertical={10}
      alignItems="center"
      gap={10}
      data-testid="touchline-score"
    >
      <YStack gap={2}>
        <Text fontSize={12} fontWeight="700" color={touchline.pale}>
          {t('touchline.gw_points')}
        </Text>
        <Text fontSize={23} fontFamily="mono" color={touchline.gold}>
          {points ?? '—'}
        </Text>
      </YStack>
      <TouchlineRank hero={hero} />
      {league ? (
        <YStack
          render={<a href="/leagues" />}
          aria-label={[league.name, rank ?? '—'].join(' · ')}
          maxWidth="29%"
          flexShrink={1}
          paddingLeft={10}
          borderLeftWidth={1}
          borderColor={touchline.slate}
          gap={2}
          cursor="pointer"
        >
          <Text numberOfLines={1} fontSize={12} fontWeight="700" color={touchline.pale}>
            {league.name}
          </Text>
          <Text fontSize={19} fontFamily="mono" color={touchline.gold}>
            {rank ? formatOrdinal(rank, locale) : '—'} ›
          </Text>
        </YStack>
      ) : null}
    </XStack>
  );
}

interface TouchlineMatchNoteProps {
  latest: LiveSquadEvent | undefined;
  provisionalBonusTotal: number;
  captain: LivePitchPlayer | undefined;
}

export function TouchlineMatchNote({
  latest,
  provisionalBonusTotal,
  captain,
}: TouchlineMatchNoteProps) {
  const { t } = useTranslation();
  let note = t('frank.page_meta');
  if (captain)
    note = [captain.name, captain.badge + ' ' + t('shared.pts'), captain.detail].join(' · ');
  if (provisionalBonusTotal > 0) note = t('touchline.bonus', { points: provisionalBonusTotal });
  if (latest) {
    const role = latest.onBench ? t('live_event.on_bench') : undefined;
    const armband = latest.isCaptain ? t('live_event.captain') : undefined;
    note = [t(EVENT_LABEL_KEY[latest.kind]), latest.playerName, role, armband, eventPoints(latest)]
      .filter(Boolean)
      .join(' · ');
  }
  return (
    <TouchlineFrank
      note={note}
      celebrate={latest !== undefined && !latest.onBench && latest.pointsDelta > 0}
      onPress={() => window.location.assign('/frank')}
    />
  );
}
