import { Text } from 'tamagui';

import { touchline } from '../../theme/touchline';

export const TOUCHLINE_SIZES = { sm: 17, md: 20, lg: 27 };

export function TouchlineWordmark({ size }: { size: number }) {
  return (
    <Text
      fontFamily="body"
      fontWeight="700"
      fontSize={size}
      lineHeight={`${size + 5}px`}
      letterSpacing={-0.8}
      color={touchline.cream}
      style={{ transform: [{ skewX: '-9deg' }] }}
    >
      SimplyFPL
    </Text>
  );
}

export const STREAMERS = [
  { path: 'M6 4H25L23 8H4Z', fill: touchline.ochre },
  { path: 'M2 10H23L21 14H0Z', fill: touchline.gold },
  { path: 'M4 16H25L23 20H2Z', fill: touchline.mint },
];

export const BALL_PANELS =
  'M23 7l5 4-2 5h-6l-2-5z M19 2l1 3h6l1-3z M13 9l4-1-2 6-3 1z M33 9l-4-1 2 6 3 1z M15 20l4-3 3 5-4 1z M31 20l-4-3-3 5 4 1z';
