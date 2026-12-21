'use client';

import { styled, Text, XStack } from 'tamagui';

import { t } from '@simplyfpl/i18n';

import { touchline } from '../../theme/touchline';
import { BALL_PANELS, STREAMERS, TOUCHLINE_SIZES, TouchlineWordmark } from './touchline-wordmark';

type LogoVariant = 'wordmark' | 'mark' | 'lockup';
type LogoSize = 'sm' | 'md' | 'lg';
type LogoTone = 'default' | 'inverse' | 'stadium' | 'touchline';

interface LogoProps {
  variant?: LogoVariant;
  size?: LogoSize;
  tone?: LogoTone;
  href?: string;
}

const WORDMARK_SIZE: Record<LogoSize, number> = {
  sm: 13,
  md: 16,
  lg: 21,
};

const MARK_SIZE: Record<LogoSize, number> = {
  sm: 16,
  md: 24,
  lg: 32,
};

const LOCKUP_MARK_SIZE: Record<LogoSize, number> = {
  sm: 22,
  md: 26,
  lg: 42,
};

const LOCKUP_MARK_SRC: Record<Exclude<LogoTone, 'touchline'>, string> = {
  default: '/brand/simplyfpl-mark.svg',
  inverse: '/brand/simplyfpl-mark-inverse.svg',
  stadium: '/brand/simplyfpl-mark-inverse.svg',
};

const Wrap = styled(XStack, {
  alignItems: 'center',
  gap: 0,
});

const Glyph = styled(Text, {
  fontFamily: 'mono',
  fontWeight: '500',
  letterSpacing: -0.5,
});

const WordGlyph = styled(Text, {
  fontFamily: 'body',
  fontWeight: '700',
  letterSpacing: -0.3,
});

function baseColorForTone(tone: LogoTone): string {
  if (tone === 'inverse' || tone === 'stadium') return '#FFFFFF';
  return 'color';
}

interface WordmarkGlyphsProps {
  px: number;
  wordColor: string;
  tldColor: string;
}

function WordmarkGlyphs({ px, wordColor, tldColor }: WordmarkGlyphsProps) {
  return (
    <>
      <WordGlyph fontSize={px} lineHeight={`${px}px`} color={wordColor}>
        simplyfpl
      </WordGlyph>
      <WordGlyph fontSize={px} lineHeight={`${px}px`} color={tldColor}>
        .com
      </WordGlyph>
    </>
  );
}

interface LockupMarkImageProps {
  markPx: number;
  tone: Exclude<LogoTone, 'touchline'>;
}

function LockupMarkImage({ markPx, tone }: LockupMarkImageProps) {
  return (
    <XStack
      width={markPx}
      height={markPx}
      flexShrink={0}
      style={{
        backgroundImage: `url(${LOCKUP_MARK_SRC[tone]})`,
        backgroundSize: 'contain',
        backgroundRepeat: 'no-repeat',
        backgroundPosition: 'center',
      }}
    />
  );
}

function RetroMark({ px, variant }: { px: number; variant: LogoVariant }) {
  return (
    <>
      {variant !== 'wordmark' ? (
        <svg aria-hidden="true" width={px * 1.55} height={px + 2} viewBox="0 0 35 24">
          {STREAMERS.map(({ path, fill }) => (
            <path key={fill} d={path} fill={fill} />
          ))}
          <circle cx={23} cy={12} r={11} fill={touchline.cream} stroke={touchline.ink} />
          <path d={BALL_PANELS} fill={touchline.ink} />
        </svg>
      ) : null}
      {variant !== 'mark' ? <TouchlineWordmark size={px} /> : null}
    </>
  );
}

export function Logo({ variant = 'wordmark', size = 'md', tone = 'default', href }: LogoProps) {
  const baseColor = baseColorForTone(tone);
  const isAccentTone = tone !== 'default';
  const wordColor = isAccentTone ? '#FFFFFF' : '#0F766E';
  const tldColor = isAccentTone ? '#34D399' : '#0F766E';
  const linkProps = href ? { render: <a href={href} aria-label={t('logo.aria_label')} /> } : {};

  if (tone === 'touchline') {
    return (
      <Wrap {...linkProps} gap={4}>
        <RetroMark px={TOUCHLINE_SIZES[size]} variant={variant} />
      </Wrap>
    );
  }
  if (variant === 'lockup') {
    const px = WORDMARK_SIZE[size];
    const markPx = LOCKUP_MARK_SIZE[size];
    return (
      <Wrap {...linkProps} gap={9}>
        <LockupMarkImage markPx={markPx} tone={tone} />
        <XStack alignItems="center" gap={0}>
          <WordmarkGlyphs px={px} wordColor={wordColor} tldColor={tldColor} />
        </XStack>
      </Wrap>
    );
  }

  if (variant === 'mark') {
    const px = MARK_SIZE[size];
    return (
      <Wrap {...linkProps}>
        <Glyph fontSize={px} lineHeight={`${px}px`} color={baseColor}>
          s
        </Glyph>
        <Glyph fontSize={px} lineHeight={`${px}px`} color={tldColor}>
          .
        </Glyph>
      </Wrap>
    );
  }

  const px = WORDMARK_SIZE[size];
  return (
    <Wrap {...linkProps}>
      <WordmarkGlyphs px={px} wordColor={wordColor} tldColor={tldColor} />
    </Wrap>
  );
}
