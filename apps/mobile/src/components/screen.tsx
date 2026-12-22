import type { ReactNode } from 'react';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Logo, ScrollView, touchline, XStack, YStack } from '@simplyfpl/ui';

import { screenPadding } from '@/components/screen-insets';
import { useMobileThemeMode } from '@/lib/mobile-theme-provider';

interface ScreenProps {
  children?: ReactNode;
  headerAction?: ReactNode;
  gap?: number;
  topInset?: boolean;
  /**
   * Stable handle for E2E flows, e.g. "screen-planner". Asserting on this
   * instead of visible copy keeps a smoke test working when wording changes,
   * while still failing when a screen throws and renders nothing.
   */
  testID?: string;
}

// Native page scaffold: scrollable, warm-neutral background, tab-bar-safe
// bottom padding. Replaces the web <PageShell> (which centres a max-width
// column for desktop) with a phone-width column. Pass topInset on screens
// with no native header so content clears the status bar / notch.
export function Screen({
  children,
  gap = 12,
  topInset = false,
  testID,
  headerAction,
}: ScreenProps) {
  const { theme } = useMobileThemeMode();
  const isRetro = theme === 'touchline' && topInset;
  const insets = useSafeAreaInsets();
  const padding = screenPadding(topInset, insets.top);
  return (
    <YStack
      flex={1}
      backgroundColor={isRetro ? touchline.ink : 'background'}
      paddingTop={padding.frameTop}
    >
      {isRetro ? (
        <XStack
          backgroundColor={touchline.ink}
          paddingHorizontal={12}
          minHeight={45}
          alignItems="center"
          justifyContent="space-between"
          borderBottomWidth={1}
          borderBottomColor={touchline.slate}
        >
          <Logo variant="lockup" tone="touchline" />
          {headerAction}
        </XStack>
      ) : null}
      <ScrollView
        backgroundColor="background"
        flex={1}
        testID={testID}
        keyboardShouldPersistTaps="handled"
      >
        <YStack paddingHorizontal={12} paddingTop={padding.contentTop} paddingBottom={48} gap={gap}>
          {children}
        </YStack>
      </ScrollView>
    </YStack>
  );
}
