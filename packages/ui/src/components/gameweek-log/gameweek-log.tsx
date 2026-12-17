'use client';

import { styled, Text, XStack, YStack } from 'tamagui';

import type { LiveEventTone } from '../live-event-toast';

const List = styled(YStack, {
  margin: 0,
  padding: 0,
});

const Row = styled(XStack, {
  alignItems: 'center',
  gap: 12,
  paddingVertical: 10,
  borderBottomWidth: 1,
  borderBottomColor: '$border',
  borderStyle: 'solid',
  variants: {
    last: {
      true: { borderBottomWidth: 0 },
    },
  } as const,
});

const Time = styled(Text, {
  fontFamily: '$mono',
  fontSize: 11,
  color: '$colorSubtle',
  width: 40,
  flexShrink: 0,
});

const Kind = styled(Text, {
  fontFamily: '$body',
  fontSize: 9.5,
  fontWeight: '700',
  textTransform: 'uppercase',
  letterSpacing: 1,
  variants: {
    tone: {
      positive: { color: '$positive' },
      negative: { color: '$negative' },
      neutral: { color: '$colorSubtle' },
    },
  } as const,
  defaultVariants: { tone: 'neutral' },
});

const Points = styled(Text, {
  fontFamily: '$mono',
  fontSize: 15,
  fontWeight: '500',
  variants: {
    tone: {
      positive: { color: '$positive' },
      negative: { color: '$negative' },
      neutral: { color: '$colorMuted' },
    },
  } as const,
  defaultVariants: { tone: 'neutral' },
});

export interface GameweekLogItem {
  /** Stable per occurrence. */
  id: string;
  /** When it was seen, already formatted, e.g. "14:05". */
  time: string;
  /** Short label for what happened, e.g. "Goal". */
  kind: string;
  /** Who it happened to. */
  title: string;
  /** Optional qualifier, e.g. "your captain". */
  detail?: string | undefined;
  /** Signed points swing, already formatted, e.g. "+8". */
  points?: string | undefined;
  tone: LiveEventTone;
}

export interface GameweekLogProps {
  items: GameweekLogItem[];
  /** Shown when nothing has happened yet. */
  emptyText: string;
}

/**
 * The running story of the gameweek for one squad, newest first.
 *
 * It sits still on the page, unlike the alerts, so the reader can scroll back
 * through it. The alerts already announce each event to screen readers, so the
 * list is not a live region.
 */
export function GameweekLog({ items, emptyText }: GameweekLogProps) {
  if (items.length === 0) {
    return (
      <Text fontFamily="$body" fontSize={12.5} color="$colorMuted" lineHeight={18}>
        {emptyText}
      </Text>
    );
  }
  return (
    <List render="ul">
      {items.map((item, index) => (
        <Row key={item.id} render="li" last={index === items.length - 1}>
          <Time>{item.time}</Time>
          <YStack flex={1} minWidth={0}>
            <Kind tone={item.tone}>{item.kind}</Kind>
            <Text
              fontFamily="$body"
              fontSize={13}
              fontWeight="600"
              color="$color"
              numberOfLines={1}
            >
              {item.title}
            </Text>
            {item.detail ? (
              <Text fontFamily="$body" fontSize={11} color="$colorSubtle" numberOfLines={1}>
                {item.detail}
              </Text>
            ) : null}
          </YStack>
          {item.points ? <Points tone={item.tone}>{item.points}</Points> : null}
        </Row>
      ))}
    </List>
  );
}
