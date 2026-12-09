import { Button, Card, Text, XStack, YStack } from '@simplyfpl/ui';

interface LiveDataNoticeProps {
  isFailed: boolean;
  onRetry: () => void;
}

// Shown above the rivals board until live points arrive. When the request has
// failed it says so and offers a retry, instead of loading forever.
export function LiveDataNotice({ isFailed, onRetry }: LiveDataNoticeProps) {
  if (!isFailed) {
    return (
      <Card paddingHorizontal={16} paddingVertical={14}>
        <Text fontFamily="$body" fontSize={12} color="$colorSubtle">
          Loading live data…
        </Text>
      </Card>
    );
  }
  return (
    <Card paddingHorizontal={16} paddingVertical={14}>
      <YStack gap={10}>
        <Text fontFamily="$body" fontSize={12} color="$danger">
          Live points didn&apos;t load, so the scores below may be out of date.
        </Text>
        <XStack>
          <Button tone="primary" size="sm" onPress={onRetry}>
            Try again
          </Button>
        </XStack>
      </YStack>
    </Card>
  );
}
