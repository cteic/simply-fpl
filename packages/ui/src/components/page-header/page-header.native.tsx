import type { ReactNode } from 'react';

import { StyleSheet } from 'react-native';

import { LinearGradient } from 'expo-linear-gradient';

import { styled, Text, XStack, YStack } from 'tamagui';

import { colors } from '../../theme/colors';

const Header = styled(XStack, {
  alignItems: 'flex-start',
  justifyContent: 'space-between',
  marginBottom: 24,
  $sm: { flexDirection: 'column', gap: 12 },
});

const Title = styled(Text, {
  fontFamily: '$body',
  fontSize: '$13',
  fontWeight: '600',
  letterSpacing: '$2',
  color: '$color',
});

const Meta = styled(Text, {
  fontFamily: '$body',
  fontSize: '$4',
  letterSpacing: '$6',
  color: '$colorMuted',
  marginTop: 5,
});

interface PageHeaderProps {
  title: string | ReactNode;
  meta?: string;
  right?: ReactNode;
  tone?: 'plain' | 'stadium';
  /**
   * Phone density: a slim band rather than a hero. The full-height header cost
   * every mobile screen roughly a fifth of its first fold.
   */
  compact?: boolean;
}

const STADIUM_STOPS = [colors.stadium1, colors.stadium2, colors.stadium3] as const;
const STADIUM_LOCATIONS = [0, 0.45, 1] as const;

function stadiumFrameProps(compact: boolean) {
  return compact
    ? { borderRadius: 12, marginBottom: 0, paddingHorizontal: 14, paddingVertical: 10 }
    : { borderRadius: 14, marginBottom: 20, paddingHorizontal: 22, paddingVertical: 20 };
}

interface StadiumTitleProps {
  title: string | ReactNode;
  compact: boolean;
}

function StadiumTitle({ title, compact }: StadiumTitleProps) {
  if (typeof title !== 'string') return title;
  return (
    <Text
      fontFamily="$body"
      fontSize={compact ? 17 : '$13'}
      fontWeight="600"
      letterSpacing="$2"
      color="#FFFFFF"
    >
      {title}
    </Text>
  );
}

interface StadiumMetaProps {
  meta: string;
  compact: boolean;
}

function StadiumMeta({ meta, compact }: StadiumMetaProps) {
  return (
    <Text
      fontFamily="$body"
      fontSize={compact ? 11.5 : '$4'}
      {...(compact ? { numberOfLines: 2 } : {})}
      letterSpacing="$6"
      color="rgba(255,255,255,0.72)"
      marginTop={5}
    >
      {meta}
    </Text>
  );
}

interface StadiumPageHeaderProps {
  title: string | ReactNode;
  meta: string | undefined;
  right: ReactNode;
  compact: boolean;
}

function StadiumPageHeader({ title, meta, right, compact }: StadiumPageHeaderProps) {
  return (
    <YStack {...stadiumFrameProps(compact)} overflow="hidden" backgroundColor="$brand">
      <LinearGradient
        colors={STADIUM_STOPS}
        locations={STADIUM_LOCATIONS}
        start={{ x: 0.9, y: 0 }}
        end={{ x: 0.1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <XStack alignItems="center" justifyContent="space-between" gap={12} flexWrap="wrap">
        <YStack flexShrink={1}>
          <StadiumTitle title={title} compact={compact} />
          {meta ? <StadiumMeta meta={meta} compact={compact} /> : null}
        </YStack>
        {right ? <YStack>{right}</YStack> : null}
      </XStack>
    </YStack>
  );
}

export function PageHeader({
  title,
  meta,
  right,
  tone = 'plain',
  compact = false,
}: PageHeaderProps) {
  if (tone === 'stadium') {
    return <StadiumPageHeader title={title} meta={meta} right={right} compact={compact} />;
  }

  return (
    <Header>
      <YStack>
        {typeof title === 'string' ? <Title>{title}</Title> : title}
        {meta ? <Meta>{meta}</Meta> : null}
      </YStack>
      {right ? <YStack>{right}</YStack> : null}
    </Header>
  );
}
