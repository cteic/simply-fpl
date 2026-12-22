import type { ReactNode } from 'react';

import { Text, XStack, YStack } from 'tamagui';

import { touchline as ink } from '../../theme';
import { Path, Svg } from './touchline-svg';

// Stretch the markings to the available field. Each row remains a native control.
const STRIPES = Array.from({ length: 6 }, (_, i) => `M0 ${i * 64}h390v32H0Z`).join(' ');
const MARKINGS = [
  'M21 12H369L381 376H9Z M15 191H375',
  'M103 12L102 70H288L287 12 M150 12V35H240V12 M159 70Q195 103 231 70',
  'M96 376L97 309H293L294 376 M144 376V351H246V376 M158 309Q195 273 232 309',
  'M140 191a55 48 0 1 0 110 0a55 48 0 1 0 -110 0',
].join(' ');

function Grass() {
  return (
    <YStack position="absolute" top={0} bottom={0} left={0} right={0} pointerEvents="none">
      <Svg width="100%" height="100%" viewBox="0 0 390 386" preserveAspectRatio="none" aria-hidden>
        <Path d={STRIPES} fill={ink.stripe} />
        <Path d={MARKINGS} stroke={ink.pale} strokeOpacity={0.54} strokeWidth={1.4} fill="none" />
        <Path d="M193 191a2 2 0 1 0 4 0a2 2 0 1 0 -4 0" fill={ink.pale} />
      </Svg>
    </YStack>
  );
}

interface FieldProps {
  children: ReactNode;
  formation: string;
  pitchNote?: string | undefined;
}

function Tags({ formation, pitchNote }: Omit<FieldProps, 'children'>) {
  return (
    <XStack
      position="absolute"
      left="7%"
      right="7%"
      top={22}
      justifyContent="space-between"
      pointerEvents="none"
    >
      <Text
        backgroundColor={ink.ink}
        paddingHorizontal={9}
        paddingVertical={3}
        fontFamily="mono"
        fontSize={13}
        color={ink.cream}
      >
        {formation}
      </Text>
      {pitchNote ? (
        <Text
          backgroundColor={ink.ink}
          paddingHorizontal={6}
          paddingVertical={3}
          fontFamily="body"
          fontWeight="700"
          maxWidth="35%"
          numberOfLines={1}
          fontSize={12}
          color={ink.cream}
        >
          {pitchNote}
        </Text>
      ) : null}
    </XStack>
  );
}

export function TouchlineField({ children, formation, pitchNote }: FieldProps) {
  return (
    <YStack
      backgroundColor={ink.grass}
      position="relative"
      borderTopWidth={2}
      borderColor={ink.deep}
      paddingHorizontal={6}
      paddingTop={20}
      paddingBottom={18}
    >
      <Grass />
      <Tags formation={formation} pitchNote={pitchNote} />
      <YStack position="relative" gap={20}>
        {children}
      </YStack>
    </YStack>
  );
}
