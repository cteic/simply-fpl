'use client';

import { styled, Text, XStack, YStack } from 'tamagui';

import { t } from '@simplyfpl/i18n';

import { colors } from '../../theme/colors';
import { TouchlinePill } from './touchline-status';

/**
 * LiveStatusPill
 * --------------
 * One pill that encompasses the three things the nav used to spread across
 * separate chips: live freshness, your live rank, and the next deadline.
 * Segments are divided by hairlines so it reads as a single elegant unit.
 * Rank and deadline segments are optional (e.g. the landing page has no rank).
 *
 * Colours are literal hex/rgba rather than theme tokens: the stadium token set
 * does not resolve to CSS variables in this build (tokens fall back to black),
 * so the pill states its own palette to render reliably on the light nav.
 */

const Pill = styled(XStack, {
  alignItems: 'center',
  gap: 8,
  backgroundColor: '#FFFFFF',
  borderColor: '#CDD0C5',
  borderWidth: 1,
  paddingHorizontal: 11,
  paddingVertical: 4,
  borderRadius: '7',
  // Note: no Tamagui `animation`/`transition` here. This pill is always
  // mounted while the entry id loads (href toggles undefined → "/"), and a
  // toggling animation prop changes the hook count on the same instance,
  // which crashes with "rendered fewer hooks than expected".
  variants: {
    interactive: {
      true: { cursor: 'pointer', backgroundColor: 'hover:#F2F2EF' },
    },
  } as const,
});

const ANCHOR_STYLE = { textDecoration: 'none' as const };

const Dot = styled(YStack, {
  width: 6,
  height: 6,
  borderRadius: 999,
  variants: {
    tone: {
      fresh: { backgroundColor: '#15803D' },
      stale: { backgroundColor: '#B45309' },
      cold: { backgroundColor: '#C2333B' },
    },
  } as const,
});

const Divider = styled(YStack, {
  width: 1,
  height: 12,
  backgroundColor: '#E2E4DC',
});

const HideSm = styled(XStack, {
  alignItems: 'center',
  gap: 8,
  display: 'sm:none',
});

const DividerSm = styled(Divider, {
  display: 'sm:none',
});

const LiveLabel = styled(Text, {
  fontFamily: 'body',
  fontSize: '2',
  fontWeight: '600',
  letterSpacing: '9',
  textTransform: 'uppercase',
  variants: {
    tone: {
      fresh: { color: '#15803D' },
      stale: { color: '#B45309' },
      cold: { color: '#C2333B' },
    },
  } as const,
});

const MetaLabel = styled(Text, {
  fontFamily: 'body',
  fontSize: 9.5,
  fontWeight: '600',
  letterSpacing: '9',
  textTransform: 'uppercase',
  color: '#566055',
});

const RankValue = styled(Text, {
  fontFamily: 'mono',
  fontSize: 13.5,
  fontWeight: '500',
  color: '#15201A',
  letterSpacing: '1',
});

const Move = styled(Text, {
  fontFamily: 'mono',
  fontSize: 10.5,
  fontWeight: '500',
  marginLeft: 3,
  variants: {
    move: {
      up: { color: '#15803D' },
      down: { color: '#C2333B' },
      flat: { color: colors.t3 },
    },
  } as const,
});

const DeadlineValue = styled(Text, {
  fontFamily: 'mono',
  fontSize: '3',
  fontWeight: '500',
  color: '#0F766E',
});

const PillInner = styled(XStack, {
  alignItems: 'center',
  gap: 8,
});

const TeamValue = styled(Text, {
  fontFamily: 'mono',
  fontSize: 12,
  fontWeight: '500',
  color: '#15201A',
  letterSpacing: '1',
});

const DeselectButton = styled(XStack, {
  alignItems: 'center',
  justifyContent: 'center',
  width: 17,
  height: 17,
  borderRadius: 99,
  cursor: 'pointer',
  backgroundColor: 'hover:#FBEBEC',
  display: 'sm:none',
});

type MoveDirection = 'up' | 'down' | 'flat';
type FreshnessTone = 'fresh' | 'stale' | 'cold';

export interface LiveStatusPillProps {
  retro?: boolean;
  liveLabel: string;
  agoMs?: number | null;
  rank?: number | null;
  movement?: number | null;
  direction?: MoveDirection | null;
  deadlineLabel?: string;
  deadlineCountdown?: string;
  href?: string;
  teamId?: number | null;
  onDeselect?: () => void;
}

function toneForAge(ms: number | null | undefined): FreshnessTone {
  if (ms === null || ms === undefined) return 'fresh';
  if (ms < 30_000) return 'fresh';
  if (ms < 90_000) return 'stale';
  return 'cold';
}

function compactMovement(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1000) {
    const k = abs / 1000;
    return k >= 10 ? `${Math.round(k)}k` : `${k.toFixed(1).replace(/\.0$/, '')}k`;
  }
  return String(abs);
}

interface RankMoveProps {
  movement: number | null | undefined;
  dir: MoveDirection;
}

function RankMove({ movement, dir }: RankMoveProps) {
  const shouldShowMove =
    typeof movement === 'number' && movement !== 0 && (dir === 'up' || dir === 'down');
  if (!shouldShowMove) return null;
  return (
    <Move move={dir}>
      {dir === 'up' ? '↑' : '↓'}
      {compactMovement(movement)}
    </Move>
  );
}

interface RankSegmentProps {
  rank: number;
  movement: number | null | undefined;
  direction: MoveDirection | null | undefined;
}

function RankSegment({ rank, movement, direction }: RankSegmentProps) {
  const dir: MoveDirection = direction ?? 'flat';
  return (
    <>
      <DividerSm />
      <MetaLabel>{t('shared.rank')}</MetaLabel>
      <RankValue data-testid="live-status-pill-rank">{rank.toLocaleString()}</RankValue>
      <RankMove movement={movement} dir={dir} />
    </>
  );
}

interface DeadlineSegmentProps {
  deadlineLabel: string | undefined;
  deadlineCountdown: string | undefined;
}

function DeadlineSegment({ deadlineLabel, deadlineCountdown }: DeadlineSegmentProps) {
  const hasDeadline = typeof deadlineLabel === 'string' && typeof deadlineCountdown === 'string';
  if (!hasDeadline) return null;
  return (
    <HideSm>
      <Divider />
      <MetaLabel>{deadlineLabel}</MetaLabel>
      <DeadlineValue>{deadlineCountdown}</DeadlineValue>
    </HideSm>
  );
}

type PillContentProps = Pick<
  LiveStatusPillProps,
  | 'liveLabel'
  | 'agoMs'
  | 'rank'
  | 'movement'
  | 'direction'
  | 'deadlineLabel'
  | 'deadlineCountdown'
  | 'teamId'
>;

function PillContent({
  liveLabel,
  agoMs,
  rank,
  movement,
  direction,
  deadlineLabel,
  deadlineCountdown,
  teamId,
}: PillContentProps) {
  const tone = toneForAge(agoMs);
  const hasRank = rank !== null && rank !== undefined;
  const hasTeam = teamId !== null && teamId !== undefined;

  const liveLabelNode = <LiveLabel tone={tone}>{liveLabel}</LiveLabel>;

  return (
    <>
      <Dot tone={tone} />
      {hasRank ? <HideSm>{liveLabelNode}</HideSm> : liveLabelNode}

      {hasRank ? <RankSegment rank={rank} movement={movement} direction={direction} /> : null}

      {hasTeam ? (
        <HideSm>
          <Divider />
          <MetaLabel>{t('shared.team')}</MetaLabel>
          <TeamValue>{teamId}</TeamValue>
        </HideSm>
      ) : null}

      <DeadlineSegment deadlineLabel={deadlineLabel} deadlineCountdown={deadlineCountdown} />
    </>
  );
}

interface DeselectControlProps {
  onDeselect: () => void;
}

function DeselectControl({ onDeselect }: DeselectControlProps) {
  return (
    <DeselectButton
      render={
        <button
          type="button"
          title={t('live_status_pill.deselect_title')}
          aria-label={t('live_status_pill.deselect_title')}
        />
      }
      onPress={onDeselect}
    >
      <svg width={9} height={9} viewBox="0 0 9 9" fill="none" aria-hidden="true">
        <path d="M2 2l5 5M7 2l-5 5" stroke="#C2333B" strokeWidth="1.3" strokeLinecap="round" />
      </svg>
    </DeselectButton>
  );
}

export function LiveStatusPill({ href, onDeselect, retro, ...contentProps }: LiveStatusPillProps) {
  if (retro)
    return (
      <TouchlinePill
        age={toneForAge(contentProps.agoMs)}
        moveLabel={compactMovement(contentProps.movement ?? 0)}
        {...contentProps}
        {...(href ? { href } : {})}
        {...(onDeselect ? { onDeselect } : {})}
      />
    );
  const hasTeam = contentProps.teamId !== null && contentProps.teamId !== undefined;
  const content = <PillContent {...contentProps} />;

  const deselectControl =
    hasTeam && onDeselect ? <DeselectControl onDeselect={onDeselect} /> : null;

  if (href !== undefined) {
    return (
      <Pill interactive data-testid="live-status-pill">
        <PillInner render={<a href={href} role="link" style={ANCHOR_STYLE} />}>{content}</PillInner>
        {deselectControl}
      </Pill>
    );
  }

  return (
    <Pill data-testid="live-status-pill">
      <PillInner>{content}</PillInner>
      {deselectControl}
    </Pill>
  );
}
