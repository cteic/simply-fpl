import { useEffect, useRef } from 'react';

import { Animated, Easing } from 'react-native';

import { useTheme } from 'tamagui';

import { YStack } from '@simplyfpl/ui';

const CYCLE_MS = 60_000;

interface RefreshBarProps {
  paused?: boolean;
}

export function RefreshBar({ paused = false }: RefreshBarProps) {
  const progress = useRef(new Animated.Value(0)).current;
  const theme = useTheme();

  useEffect(() => {
    if (paused) return undefined;
    progress.setValue(0);
    const loop = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: CYCLE_MS,
        easing: Easing.linear,
        useNativeDriver: false,
      })
    );
    loop.start();
    return () => loop.stop();
  }, [paused, progress]);

  const width = progress.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <YStack flex={1} height={4} borderRadius={2} backgroundColor="$overlay4" overflow="hidden">
      <Animated.View
        style={{
          height: 4,
          borderRadius: 2,
          backgroundColor: theme.stadiumAccent.val,
          width,
        }}
      />
    </YStack>
  );
}
