import { useEffect, useState } from 'react';

import { useThemeName } from 'tamagui';

import type { UseLiveRankEstimateResult } from '@simplyfpl/features/live-rank';
import { formatCompactRank } from '@simplyfpl/fpl-client';
import type { SeasonStory } from '@simplyfpl/types';
import {
  FeatureSurface,
  Logo,
  NumberTicker,
  resolveThemeName,
  TeamPill,
  Text,
  XStack,
  YStack,
} from '@simplyfpl/ui';

import { RankSparkline } from '@/components/rank-sparkline';
import { RefreshBar } from '@/components/refresh-bar';
import type { HeroStatus } from '@/views/live-rank-summary';

export type SubsMode = 'pre' | 'post';

function formatLiveAgo(ms: number | null): string {
  if (ms === null || ms < 5_000) return 'just now';
  if (ms < 60_000) return `${Math.floor(ms / 1000)}s ago`;
  if (ms < 3_600_000) return `${Math.floor(ms / 60_000)}m ago`;
  return `${Math.floor(ms / 3_600_000)}h ago`;
}

/**
 * One line of season context under the rank chart: the current run of arrows
 * and the best rank reached. Null when there is nothing settled to report.
 */
export function describeSeason(story: SeasonStory): string | null {
  const parts: string[] = [];
  if (story.streak.length >= 2) {
    parts.push(`${story.streak.length} ${story.streak.direction} arrows running`);
  } else if (story.greenArrows + story.redArrows > 0) {
    parts.push(`${story.greenArrows} green, ${story.redArrows} red arrows`);
  }
  if (story.bestRank) {
    // "best 1,605,173 (GW1)" read as if the screen were about gameweek 1.
    parts.push(`season best ${story.bestRank.rank.toLocaleString()} in GW${story.bestRank.gw}`);
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}

/**
 * The hold line: what is still needed to keep position, or how clear they are.
 *
 * Zero gets its own wording. At kickoff nothing has been scored and the field
 * average is zero too, so the difference is zero, and "holding, 0 clear" reads
 * as a bug.
 */
function describeHold(holdFromHere: number): string {
  if (holdFromHere > 0) return `${holdFromHere} more to hold`;
  if (holdFromHere === 0) return 'level with the field';
  return `holding · ${Math.abs(holdFromHere)} clear`;
}

function LiveDot() {
  const [isBright, setBright] = useState(true);
  useEffect(() => {
    const id = setInterval(() => setBright((v) => !v), 1500);
    return () => clearInterval(id);
  }, []);
  return (
    <YStack
      width={6}
      height={6}
      borderRadius={99}
      backgroundColor="stadiumAccent"
      opacity={isBright ? 1 : 0.3}
    />
  );
}

interface SubsToggleButtonProps {
  label: string;
  active: boolean;
  onPress: () => void;
}

function SubsToggleButton({ label, active, onPress }: SubsToggleButtonProps) {
  return (
    <Text
      onPress={onPress}
      fontFamily="body"
      fontSize={11}
      fontWeight="600"
      paddingHorizontal={11}
      paddingVertical={4}
      color={active ? 'stadium3' : 'inverseStrong'}
      backgroundColor={active ? 'stadiumAccent' : 'transparent'}
      opacity="press:0.7"
    >
      {label}
    </Text>
  );
}

interface HeroLabelRowProps {
  heroLabel: string;
  hasAutosubs: boolean;
  subsMode: SubsMode;
  onChangeSubsMode: (mode: SubsMode) => void;
}

function HeroLabelRow({ heroLabel, hasAutosubs, subsMode, onChangeSubsMode }: HeroLabelRowProps) {
  return (
    <XStack alignItems="center" justifyContent="space-between" gap={8} flexWrap="wrap">
      <Text
        fontFamily="body"
        fontSize={10}
        fontWeight="600"
        textTransform="uppercase"
        letterSpacing={1.4}
        color="stadiumAccent"
      >
        {heroLabel}
      </Text>
      {hasAutosubs ? (
        <XStack
          alignItems="center"
          borderWidth={1}
          borderColor="overlay5"
          borderRadius={99}
          overflow="hidden"
        >
          <SubsToggleButton
            label="Pre"
            active={subsMode === 'pre'}
            onPress={() => onChangeSubsMode('pre')}
          />
          <SubsToggleButton
            label="Post"
            active={subsMode === 'post'}
            onPress={() => onChangeSubsMode('post')}
          />
        </XStack>
      ) : null}
    </XStack>
  );
}

function MovedBadge({ movementLabel }: { movementLabel: string | null }) {
  return (
    <XStack
      alignItems="center"
      backgroundColor="stadiumAccent"
      paddingHorizontal={9}
      paddingVertical={2}
      borderRadius={99}
    >
      <Text fontFamily="mono" fontSize={12.5} fontWeight="500" color="stadium3">
        {movementLabel}
      </Text>
    </XStack>
  );
}

function LiveBadge() {
  return (
    <XStack
      alignItems="center"
      gap={6}
      borderWidth={1}
      borderColor="overlay5"
      paddingHorizontal={9}
      paddingVertical={2}
      borderRadius={99}
    >
      <LiveDot />
      <Text fontFamily="body" fontSize={12} color="inverseStrong">
        live
      </Text>
    </XStack>
  );
}

interface HeroStatusRowProps {
  heroStatus: HeroStatus;
  movementLabel: string | null;
  currentGw: number | null;
  preGwRank: number;
  subsAltLabel: string | null;
  isLoading: boolean;
  agoMs: number | null;
}

function HeroStatusRow(props: HeroStatusRowProps) {
  const { heroStatus, movementLabel, currentGw, preGwRank, subsAltLabel, isLoading, agoMs } = props;
  return (
    <XStack alignItems="center" gap={8} marginTop={2} flexWrap="wrap">
      {heroStatus === 'final' ? (
        <Text fontFamily="body" fontSize={12} color="inverseStrong">
          {`final after GW${currentGw ?? ''}`}
        </Text>
      ) : null}
      {heroStatus === 'moved' ? <MovedBadge movementLabel={movementLabel} /> : null}
      {heroStatus === 'live' ? <LiveBadge /> : null}
      {heroStatus === 'final' ? null : (
        <Text fontFamily="body" fontSize={12} color="inverseSoft">
          {`was ${preGwRank.toLocaleString()}`}
        </Text>
      )}
      {subsAltLabel ? (
        <Text fontFamily="mono" fontSize={12} color="inverseStrong">
          {subsAltLabel}
        </Text>
      ) : null}
      <Text fontFamily="body" fontSize={10.5} color="inverseSoft" marginLeft="auto">
        {isLoading ? 'updating…' : `updated ${formatLiveAgo(agoMs)}`}
      </Text>
    </XStack>
  );
}

function RankTargetsRow({
  targets,
}: {
  targets: NonNullable<UseLiveRankEstimateResult['targets']>;
}) {
  return (
    <XStack alignItems="center" gap={10} marginTop={6} flexWrap="wrap" testID="rank-targets">
      <Text fontFamily="mono" fontSize={12.5} color="inverseStrong">
        {describeHold(targets.holdFromHere)}
      </Text>
      {targets.nextTarget ? (
        <Text fontFamily="mono" fontSize={12.5} color="inverseSoft">
          {`top ${formatCompactRank(targets.nextTarget.rank)} needs ${targets.nextTarget.pointsFromHere} more`}
        </Text>
      ) : null}
    </XStack>
  );
}

function SeasonLine({ seasonLine }: { seasonLine: string }) {
  return (
    <Text
      fontFamily="body"
      fontSize={11}
      color="inverseMuted"
      marginTop={4}
      numberOfLines={1}
      testID="season-line"
    >
      {seasonLine}
    </Text>
  );
}

export interface HeroCardProps extends HeroStatusRowProps, HeroLabelRowProps {
  entryId: number;
  onChangeTeam: () => void;
  heroRank: number | null;
  targets: UseLiveRankEstimateResult['targets'];
  sparkPoints: string | null;
  seasonLine: string | null;
}

export function HeroCard(props: HeroCardProps) {
  const { entryId, onChangeTeam, heroRank } = props;
  // Quiet puts the hero on a light surface, where the white stadium lockup
  // would vanish.
  const themeName = resolveThemeName(useThemeName());
  const logoTone = themeName === 'quiet' ? 'default' : 'stadium';
  return (
    <FeatureSurface
      borderRadius={12}
      paddingHorizontal={14}
      paddingVertical={10}
      testID={`hero-surface-${themeName}`}
    >
      <XStack alignItems="center" justifyContent="space-between" gap={8} marginBottom={4}>
        <Logo variant="lockup" tone={logoTone} size="sm" />
        <TeamPill teamId={entryId} onPress={onChangeTeam} />
      </XStack>
      <HeroLabelRow {...props} />

      <NumberTicker
        testID="live-rank-value"
        value={heroRank}
        format={(n) => n.toLocaleString()}
        fontFamily="mono"
        fontSize={36}
        lineHeight="38px"
        fontWeight="400"
        letterSpacing={-1.5}
        color="inverse"
        marginTop={0}
      />

      <RankExtras {...props} />
    </FeatureSurface>
  );
}

export function RankExtras(props: HeroCardProps) {
  const { targets, sparkPoints, seasonLine, isLoading } = props;
  return (
    <>
      <HeroStatusRow {...props} />

      {targets ? <RankTargetsRow targets={targets} /> : null}

      {sparkPoints ? <RankSparkline points={sparkPoints} /> : null}
      {seasonLine ? <SeasonLine seasonLine={seasonLine} /> : null}

      <XStack marginTop={6}>
        <RefreshBar paused={isLoading} />
      </XStack>
    </>
  );
}
