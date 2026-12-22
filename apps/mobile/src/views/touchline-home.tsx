import { useState } from 'react';

import { useRouter } from 'expo-router';

import { formatOrdinal, useTranslation } from '@simplyfpl/i18n';
import type { FplEntryLeague, LiveSquadEvent } from '@simplyfpl/types';
import {
  touchline as ink,
  NumberTicker,
  Text,
  TouchlineButton,
  TouchlineFrank,
  TouchlinePitch,
  TouchlineTitle,
  XStack,
  YStack,
} from '@simplyfpl/ui';

import { RankExtras } from '@/views/live-rank-hero';
import type { HeroCardProps } from '@/views/live-rank-hero';
import type { LivePitchProps } from '@/views/live-rank-sections';
import { matchNote } from '@/views/touchline-data';

interface TouchlineHomeProps extends HeroCardProps, LivePitchProps {
  displayedPoints: number;
  league: FplEntryLeague | undefined;
  event: LiveSquadEvent | undefined;
}

function RankSummary({ heroRank, heroLabel, movementLabel }: HeroCardProps) {
  return (
    <YStack flex={1} borderLeftWidth={1} borderColor={ink.slate} paddingLeft={10}>
      <Text fontFamily="body" fontWeight="700" fontSize={12} color={ink.pale}>
        {heroLabel}
      </Text>
      <XStack alignItems="center" gap={4} flexWrap="wrap">
        <NumberTicker
          testID="live-rank-value"
          value={heroRank}
          format={(n) => n.toLocaleString()}
          fontFamily="mono"
          fontSize={20}
          letterSpacing={-0.8}
          color={ink.cream}
        />
        {movementLabel ? (
          <Text
            fontFamily="mono"
            fontSize={12}
            color={movementLabel.startsWith('↑') ? ink.mint : ink.paper}
          >
            {movementLabel}
          </Text>
        ) : null}
      </XStack>
    </YStack>
  );
}

function TouchlineScores(props: TouchlineHomeProps) {
  const { displayedPoints, isReady, league } = props;
  const router = useRouter();
  const { locale, t } = useTranslation();
  const rank = league?.entry_rank;
  return (
    <XStack
      backgroundColor={ink.night}
      alignItems="center"
      paddingVertical={8}
      paddingHorizontal={12}
      gap={10}
      minHeight={64}
    >
      <YStack>
        <Text fontFamily="body" fontWeight="700" fontSize={12} color={ink.pale}>
          {t('touchline.gw_points')}
        </Text>
        <NumberTicker
          value={isReady ? displayedPoints : null}
          fontFamily="mono"
          fontSize={23}
          color={ink.gold}
        />
      </YStack>
      <RankSummary {...props} />
      {league ? (
        <YStack
          role="button"
          aria-label={`${league.name}, ${rank ?? '—'}`}
          minHeight={44}
          maxWidth="29%"
          justifyContent="center"
          borderLeftWidth={1}
          borderColor={ink.slate}
          paddingLeft={10}
          onPress={() => router.navigate({ pathname: '/leagues', params: { leagueId: league.id } })}
        >
          <Text fontFamily="body" fontWeight="700" fontSize={12} color={ink.pale} numberOfLines={1}>
            {league.name}
          </Text>
          <Text fontFamily="mono" fontSize={18} color={ink.gold} numberOfLines={1}>
            {rank ? formatOrdinal(rank, locale) : '—'} ›
          </Text>
        </YStack>
      ) : null}
    </XStack>
  );
}

function SubsControls({ subsMode, onChangeSubsMode }: HeroCardProps) {
  const { t } = useTranslation();
  return (
    <XStack backgroundColor={ink.night} paddingHorizontal={12} alignItems="center" gap={6}>
      <Text fontFamily="body" fontSize={13} color={ink.pale} flex={1}>
        {t('touchline.autosubs')}
      </Text>
      <TouchlineButton
        label={t('live_rank.subs_pre_label')}
        active={subsMode === 'pre'}
        onPress={() => onChangeSubsMode('pre')}
      />
      <TouchlineButton
        label={t('live_rank.subs_post_label')}
        active={subsMode === 'post'}
        onPress={() => onChangeSubsMode('post')}
      />
    </XStack>
  );
}

function SquadTitle(
  props: TouchlineHomeProps & { isList: boolean; setList: (value: boolean) => void }
) {
  const { t } = useTranslation();
  return (
    <TouchlineTitle
      title={props.teamName}
      meta={`GW${props.currentGw ?? '—'}`}
      actions={
        <XStack gap={4}>
          <TouchlineButton
            label={t('touchline.pitch')}
            active={!props.isList}
            onPress={() => props.setList(false)}
          />
          <TouchlineButton
            label={t('touchline.list')}
            active={props.isList}
            onPress={() => props.setList(true)}
          />
        </XStack>
      }
    />
  );
}

export function TouchlineHome(props: TouchlineHomeProps) {
  const [isList, setList] = useState(false);
  const { t } = useTranslation();
  const router = useRouter();
  const {
    pitchRows,
    formation,
    bench,
    event,
    provisionalBonusTotal,
    isReady,
    hasAutosubs,
    subsMode,
  } = props;
  const frank = matchNote(event, pitchRows, provisionalBonusTotal);
  const isProjected = hasAutosubs && subsMode === 'post';
  return (
    <YStack
      testID="hero-surface-touchline"
      marginHorizontal={-12}
      marginTop={-6}
      backgroundColor={ink.night}
    >
      <SquadTitle {...props} isList={isList} setList={setList} />
      <TouchlineScores {...props} />
      {hasAutosubs ? <SubsControls {...props} /> : null}
      {isReady ? (
        <TouchlinePitch
          formation={formation}
          pitchRows={pitchRows}
          bench={bench}
          list={isList}
          {...(isProjected ? { pitchNote: t('touchline.projected') } : {})}
        />
      ) : null}
      {isReady ? (
        <TouchlineFrank
          note={frank?.note ?? t('frank.page_meta')}
          celebrate={frank?.celebrate ?? false}
          onPress={() => router.navigate('/frank')}
        />
      ) : null}
      <YStack paddingHorizontal={12} paddingVertical={10}>
        <RankExtras {...props} />
      </YStack>
    </YStack>
  );
}
