import { Button, Card, Text, XStack, YStack } from '@simplyfpl/ui';

import { Screen } from '@/components/screen';
import { Header } from '@/views/rivals-board';

export interface MessageAction {
  label: string;
  tone: 'primary' | 'ghost';
  onPress: () => void;
}

interface RivalsMessageProps {
  meta: string;
  color: string;
  message: string;
  actions?: MessageAction[];
}

// Every dead end on the rivals screen says what went wrong and offers a way
// out, so a bad link or a failed request never strands the user.
export function RivalsMessage({ meta, color, message, actions = [] }: RivalsMessageProps) {
  return (
    <Screen testID="screen-rivals">
      <Header title="Rivals" meta={meta} />
      <Card paddingHorizontal={16} paddingVertical={14}>
        <YStack gap={12}>
          <Text fontFamily="$body" fontSize={13} color={color}>
            {message}
          </Text>
          {actions.length > 0 ? (
            <XStack gap={8} flexWrap="wrap">
              {actions.map((action) => (
                <Button key={action.label} tone={action.tone} size="md" onPress={action.onPress}>
                  {action.label}
                </Button>
              ))}
            </XStack>
          ) : null}
        </YStack>
      </Card>
    </Screen>
  );
}
