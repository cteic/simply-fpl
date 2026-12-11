import { useEffect } from 'react';

import { useRouter } from 'expo-router';
import type { ErrorBoundaryProps } from 'expo-router';

import { Button, Card, Text, XStack, YStack } from '@simplyfpl/ui';

import { Screen } from '@/components/screen';

interface RecoveryAction {
  label: string;
  tone: 'primary' | 'ghost';
  onPress: () => void;
}

interface RecoveryScreenProps {
  testID: string;
  title: string;
  message: string;
  actions: RecoveryAction[];
}

export function RecoveryScreen({ testID, title, message, actions }: RecoveryScreenProps) {
  return (
    <Screen testID={testID}>
      <Card paddingHorizontal={20} paddingVertical={20}>
        <YStack gap={12}>
          <Text fontFamily="$body" fontSize={19} fontWeight="600" color="$color">
            {title}
          </Text>
          <Text fontFamily="$body" fontSize={13} color="$colorMuted">
            {message}
          </Text>
          <XStack gap={8} flexWrap="wrap">
            {actions.map((action) => (
              <Button key={action.label} tone={action.tone} size="md" onPress={action.onPress}>
                {action.label}
              </Button>
            ))}
          </XStack>
        </YStack>
      </Card>
    </Screen>
  );
}

/**
 * Expo Router renders a route's exported `ErrorBoundary` in place of the route
 * when it throws while rendering. Without one, a crash leaves a blank screen in
 * a release build. Re-export it from a route file as `ErrorBoundary`.
 */
export function RouteErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const router = useRouter();

  useEffect(() => {
    console.error('Route crashed', error);
  }, [error]);

  return (
    <RecoveryScreen
      testID="screen-route-error"
      title="Something went wrong"
      message="This screen hit a problem. Try again, or head back to the home screen."
      actions={[
        { label: 'Try again', tone: 'primary', onPress: () => void retry() },
        { label: 'Go home', tone: 'ghost', onPress: () => router.navigate('/') },
      ]}
    />
  );
}
