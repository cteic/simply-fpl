import { styled, Text } from 'tamagui';

export const NavLinkBase = styled(Text, {
  fontFamily: '$body',
  fontSize: 12,
  letterSpacing: '$6',
  paddingHorizontal: 11,
  paddingVertical: 5,
  borderRadius: '$3',
  cursor: 'pointer',
  transition: 'fast',
  variants: {
    active: {
      true: { color: '$color', backgroundColor: '$border', fontWeight: '500' },
      false: {
        color: '$colorMuted',
        fontWeight: '400',
        hoverStyle: { color: '$color', backgroundColor: '$border' },
      },
    },
  } as const,
});
