'use client';

import { useThemeName } from 'tamagui';

import { formatCompactRank } from '@simplyfpl/fpl-client';
import { t } from '@simplyfpl/i18n';
import {
  colors,
  featureSurfaceStyle,
  Logo,
  NumberTicker,
  resolveThemeName,
  Text,
  XStack,
  YStack,
} from '@simplyfpl/ui';

import { describeHold, formatLiveAgo } from './live-rank-copy';
import type { LiveRankHeroModel } from './use-live-rank-model';

interface SubsToggleButtonProps {
  label: string;
  active: boolean;
  onPress: () => void;
}

function SubsToggleButton({ label, active, onPress }: SubsToggleButtonProps) {
  return (
    <Text
      render="button"
      role="button"
      onPress={onPress}
      fontFamily="body"
      fontSize={11}
      fontWeight="600"
      paddingHorizontal={11}
      paddingVertical={4}
      cursor="pointer"
      color={active ? '#0B4F49' : 'rgba(255,255,255,0.78)'}
      backgroundColor={active ? '#34D399' : 'transparent'}
    >
      {label}
    </Text>
  );
}

interface LiveRankHeroProps {
  hero: LiveRankHeroModel;
}

function HeroHeaderRow({ hero }: LiveRankHeroProps) {
  const { heroLabel, isAutosubsApplied, subsMode, onSubsModeChange } = hero;
  return (
    <XStack alignItems="center" justifyContent="space-between" gap={10} flexWrap="wrap">
      <Text
        fontFamily="body"
        fontSize={10}
        fontWeight="600"
        textTransform="uppercase"
        letterSpacing={1.4}
        color="#34D399"
      >
        {heroLabel}
      </Text>
      {isAutosubsApplied ? (
        <XStack
          alignItems="center"
          borderWidth={1}
          borderColor="rgba(255,255,255,0.28)"
          borderRadius={99}
          overflow="hidden"
          aria-label={t('live_rank.autosubs_toggle_aria')}
        >
          <SubsToggleButton
            label={t('live_rank.subs_pre_label')}
            active={subsMode === 'pre'}
            onPress={() => onSubsModeChange('pre')}
          />
          <SubsToggleButton
            label={t('live_rank.subs_post_label')}
            active={subsMode === 'post'}
            onPress={() => onSubsModeChange('post')}
          />
        </XStack>
      ) : null}
    </XStack>
  );
}

function HeroMovementRow({ hero }: LiveRankHeroProps) {
  const { estimate, movementLabel, isSettled, currentGw } = hero;
  return (
    <XStack alignItems="center" gap={10} marginTop={8} flexWrap="wrap">
      {estimate && movementLabel ? (
        <XStack
          alignItems="center"
          backgroundColor="#34D399"
          paddingHorizontal={10}
          paddingVertical={3}
          borderRadius={99}
        >
          <Text fontFamily="mono" fontSize={13} fontWeight="500" color="#0B4F49">
            {movementLabel}
          </Text>
        </XStack>
      ) : null}
      {!(estimate && movementLabel) && !isSettled ? (
        <XStack
          alignItems="center"
          borderWidth={1}
          borderColor="rgba(255,255,255,0.28)"
          paddingHorizontal={10}
          paddingVertical={3}
          borderRadius={99}
        >
          <Text fontFamily="body" fontSize={12} color="rgba(255,255,255,0.8)">
            {t('live_rank.status_live')}
          </Text>
        </XStack>
      ) : null}
      <Text fontFamily="body" fontSize={12.5} color="rgba(255,255,255,0.8)">
        {isSettled
          ? t('live_rank.final_after_gw', { gw: currentGw ?? '' })
          : t('live_rank.since_gw_start')}
      </Text>
    </XStack>
  );
}

function HeroRankDetails({ hero }: LiveRankHeroProps) {
  const { rankDetails, shouldShowPostSubs } = hero;
  if (!rankDetails) return null;
  return (
    <XStack alignItems="center" gap={10} marginTop={6} flexWrap="wrap">
      <Text fontFamily="mono" fontSize={12.5} color="rgba(255,255,255,0.85)">
        {shouldShowPostSubs
          ? `Pre-subs ~${rankDetails.preSubsRank.toLocaleString()}`
          : `Post-subs ~${rankDetails.postSubsRank.toLocaleString()}`}
      </Text>
      <Text fontFamily="body" fontSize={12.5} color="rgba(255,255,255,0.55)">
        was {rankDetails.oldRank.toLocaleString()}
      </Text>
      <Text
        fontFamily="mono"
        fontSize={12.5}
        color={rankDetails.changePct >= 0 ? '#34D399' : 'rgba(255,255,255,0.8)'}
      >
        {rankDetails.changePct >= 0 ? '+' : ''}
        {rankDetails.changePct.toFixed(1)}%
      </Text>
    </XStack>
  );
}

function HeroTargets({ hero }: LiveRankHeroProps) {
  const { targets } = hero;
  if (!targets) return null;
  return (
    <XStack alignItems="center" gap={10} marginTop={6} flexWrap="wrap">
      <Text fontFamily="mono" fontSize={12.5} color="rgba(255,255,255,0.85)">
        {describeHold(targets.holdFromHere)}
      </Text>
      {targets.nextTarget ? (
        <Text fontFamily="mono" fontSize={12.5} color="rgba(255,255,255,0.55)">
          {t('live_rank.target_needs', {
            rank: formatCompactRank(targets.nextTarget.rank),
            count: targets.nextTarget.pointsFromHere,
          })}
        </Text>
      ) : null}
    </XStack>
  );
}

function HeroSeason({ hero }: LiveRankHeroProps) {
  const { sparkPoints, seasonLine } = hero;
  return (
    <>
      {sparkPoints ? (
        <YStack height={40} marginTop={14}>
          <svg
            viewBox="0 0 400 40"
            preserveAspectRatio="none"
            style={{ width: '100%', height: '100%', overflow: 'visible' }}
          >
            <polyline
              points={sparkPoints}
              fill="none"
              stroke={colors.stadiumAccent}
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </YStack>
      ) : null}
      {seasonLine ? (
        <Text fontFamily="body" fontSize={11.5} color="rgba(255,255,255,0.72)" marginTop={4}>
          {seasonLine}
        </Text>
      ) : null}
    </>
  );
}

function HeroFreshness({ hero }: LiveRankHeroProps) {
  const { isLoading, agoMs } = hero;
  return (
    <XStack alignItems="center" gap={10} marginTop={12}>
      <YStack
        flex={1}
        height={4}
        borderRadius={2}
        backgroundColor="rgba(255,255,255,0.18)"
        overflow="hidden"
      >
        <YStack
          height={4}
          borderRadius={2}
          backgroundColor="#34D399"
          style={{ animation: 'sfRefresh 60s linear infinite' }}
        />
      </YStack>
      <Text
        fontFamily="body"
        fontSize={11}
        color="rgba(255,255,255,0.72)"
        aria-label={t('live_rank.freshness_aria')}
      >
        {isLoading ? 'Updating…' : `Updated ${formatLiveAgo(agoMs)} · refreshes every 60s`}
      </Text>
    </XStack>
  );
}

export function LiveRankHero({ hero }: LiveRankHeroProps) {
  const themeName = resolveThemeName(useThemeName());
  const heroSurface = featureSurfaceStyle(themeName, 'panel');
  const logoTone = {
    quiet: 'default',
    stadium: 'stadium',
    bold: 'stadium',
    touchline: 'touchline',
  } as const;
  return (
    <YStack
      borderRadius={14}
      overflow="hidden"
      paddingHorizontal={22}
      paddingVertical={22}
      backgroundColor="featureSurface"
      borderWidth={heroSurface.borderWidth}
      borderColor="featureBorder"
      style={{ backgroundImage: heroSurface.backgroundImage }}
    >
      <YStack marginBottom={12}>
        <Logo variant="lockup" tone={logoTone[themeName]} size="md" />
      </YStack>

      <HeroHeaderRow hero={hero} />

      <NumberTicker
        value={hero.heroRank}
        format={(n) => n.toLocaleString()}
        fontFamily="mono"
        fontSize="56px sm:44px"
        lineHeight="58px sm:46px"
        fontWeight="400"
        letterSpacing={-2}
        color="inverse"
        marginTop={6}
      />

      <HeroMovementRow hero={hero} />
      <HeroRankDetails hero={hero} />
      <HeroTargets hero={hero} />
      <HeroSeason hero={hero} />
      <HeroFreshness hero={hero} />
    </YStack>
  );
}
