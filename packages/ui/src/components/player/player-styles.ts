import { styled, Text, YStack } from 'tamagui';

export const Wrap = styled(YStack, {
  alignItems: 'center',
  gap: 5,
  width: 70,
  cursor: 'pointer',
});

export const ShirtWrap = styled(YStack, {
  position: 'relative',
  variants: {
    bench: {
      true: { opacity: 0.38 },
    },
  } as const,
});

export const Name = styled(Text, {
  fontFamily: '$body',
  fontSize: 9.5,
  fontWeight: '500',
  textAlign: 'center',
  letterSpacing: '$6',
  lineHeight: 11,
  maxWidth: 68,
  numberOfLines: 1,
  variants: {
    bench: {
      true: { color: '$colorSubtle' },
      false: { color: '$color' },
    },
  } as const,
});

export const Detail = styled(Text, {
  fontFamily: '$body',
  fontSize: 9,
  color: '$colorSubtle',
  textAlign: 'center',
});

export const ClubDot = styled(YStack, {
  width: 6,
  height: 6,
  borderRadius: 3,
  flexShrink: 0,
});

export const Ownership = styled(Text, {
  fontFamily: '$mono',
  fontSize: 8.5,
  color: '$colorSubtle',
  textAlign: 'center',
  letterSpacing: 0,
  variants: {
    partial: {
      true: { fontStyle: 'italic', color: '$colorMuted' },
    },
  } as const,
});
