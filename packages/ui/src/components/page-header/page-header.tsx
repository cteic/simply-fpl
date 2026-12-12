'use client';

import type { ReactNode } from 'react';

import { styled, Text, useThemeName, XStack, YStack } from 'tamagui';

import { featureSurfaceStyle, resolveThemeName } from '../../theme';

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

function stadiumFrameProps(compact: boolean) {
  return compact
    ? { borderRadius: 12, marginBottom: 0, paddingHorizontal: 14, paddingVertical: 10 }
    : { borderRadius: 14, marginBottom: 20, paddingHorizontal: 22, paddingVertical: 20 };
}

interface StadiumTitleProps {
  title: string | ReactNode;
  compact: boolean;
  titleColor: string;
}

function StadiumTitle({ title, compact, titleColor }: StadiumTitleProps) {
  if (typeof title !== 'string') return title;
  return (
    <Text
      render="h1"
      fontFamily="$body"
      fontSize={compact ? 17 : '$13'}
      fontWeight="600"
      letterSpacing="$2"
      color={titleColor}
    >
      {title}
    </Text>
  );
}

interface StadiumMetaProps {
  meta: string;
  compact: boolean;
  metaColor: string;
}

function StadiumMeta({ meta, compact, metaColor }: StadiumMetaProps) {
  return (
    <Text
      fontFamily="$body"
      fontSize={compact ? 11.5 : '$4'}
      letterSpacing="$6"
      color={metaColor}
      marginTop={compact ? 2 : 5}
      {...(compact ? { numberOfLines: 2 } : {})}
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
  const themeName = resolveThemeName(useThemeName());
  const surface = featureSurfaceStyle(themeName, 'panel');
  // Quiet has a light surface (no dark gradient), so hard-coded white text
  // is invisible. Stadium + Bold both render onto a dark gradient.
  const titleColor = themeName === 'quiet' ? '$color' : '#FFFFFF';
  const metaColor = themeName === 'quiet' ? '$colorMuted' : 'rgba(255,255,255,0.72)';
  return (
    <YStack
      {...stadiumFrameProps(compact)}
      overflow="hidden"
      backgroundColor="$featureSurface"
      borderWidth={surface.borderWidth}
      borderColor="$featureBorder"
      style={{ backgroundImage: surface.backgroundImage }}
    >
      <XStack alignItems="center" justifyContent="space-between" gap={12} flexWrap="wrap">
        <YStack flexShrink={1}>
          <StadiumTitle title={title} compact={compact} titleColor={titleColor} />
          {meta ? <StadiumMeta meta={meta} compact={compact} metaColor={metaColor} /> : null}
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
        {typeof title === 'string' ? <Title render="h1">{title}</Title> : title}
        {meta ? <Meta>{meta}</Meta> : null}
      </YStack>
      {right ? <YStack>{right}</YStack> : null}
    </Header>
  );
}
