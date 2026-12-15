import type { ReactNode } from 'react';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScrollView, YStack } from '@simplyfpl/ui';

import { screenPadding } from '@/components/screen-insets';

interface ScreenProps {
  children?: ReactNode;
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
export function Screen({ children, gap = 12, topInset = false, testID }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const padding = screenPadding(topInset, insets.top);
  return (
    <YStack flex={1} backgroundColor="$background" paddingTop={padding.frameTop}>
      <ScrollView flex={1} testID={testID} keyboardShouldPersistTaps="handled">
        <YStack paddingHorizontal={12} paddingTop={padding.contentTop} paddingBottom={48} gap={gap}>
          {children}
        </YStack>
      </ScrollView>
    </YStack>
  );
}
