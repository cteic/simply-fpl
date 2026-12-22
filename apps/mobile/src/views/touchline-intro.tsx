import type { ReactNode } from 'react';

import { useTranslation } from '@simplyfpl/i18n';
import {
  touchline as palette,
  TeamIdHelp,
  Text,
  TouchlineArtwork,
  TouchlineTitle,
  XStack,
  YStack,
} from '@simplyfpl/ui';

import { Screen } from '@/components/screen';

function Cover() {
  const { t } = useTranslation();
  return (
    <XStack
      testID="touchline-intro"
      borderBottomWidth={2}
      borderColor={palette.ink}
      alignItems="stretch"
    >
      <YStack flex={1} gap={8} justifyContent="center" paddingVertical={16} paddingHorizontal={14}>
        <Text
          color={palette.ink}
          fontFamily="mono"
          fontWeight="500"
          fontSize={11}
          textTransform="uppercase"
        >
          {t('touchline.weekend')}
        </Text>
        <Text
          color={palette.ink}
          fontFamily="body"
          fontWeight="700"
          fontSize={31}
          lineHeight="32px"
          letterSpacing={-1.2}
          role="heading"
          style={{ transform: [{ skewX: '-6deg' }] }}
        >
          {t('touchline.headline')}
        </Text>
      </YStack>
      <YStack
        position="relative"
        width="42%"
        minHeight={155}
        backgroundColor={palette.amber}
        borderLeftWidth={2}
        borderColor={palette.ink}
        overflow="hidden"
      >
        <TouchlineArtwork name="frank-touchline" />
      </YStack>
    </XStack>
  );
}

function Matchday() {
  const { t } = useTranslation();
  return (
    <YStack backgroundColor={palette.night}>
      <TouchlineTitle title={t('touchline.goal_title')} meta={t('touchline.matchday')} />
      <YStack gap={8} padding={16}>
        <Text color={palette.cream} fontSize={15} lineHeight="21px">
          {t('touchline.goal_copy')}
        </Text>
        <Text color={palette.mint} fontWeight="700" fontSize={13}>
          {t('touchline.compare')}
        </Text>
      </YStack>
    </YStack>
  );
}

export function TouchlineIntro({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <Screen testID="screen-home" topInset gap={0}>
      <YStack marginHorizontal={-12} marginTop={-6} backgroundColor={palette.paper}>
        <Cover />
        <YStack padding={15} gap={6}>
          <Text fontSize={15} lineHeight="20px" color={palette.ink}>
            {t('touchline.sub')}
          </Text>
          <YStack backgroundColor={palette.ink} marginTop={6} padding={12} gap={6}>
            <Text color={palette.cream} fontWeight="700" fontSize={14}>
              {t('touchline.id')}
            </Text>
            {children}
            <Text fontSize={13} color={palette.cream}>
              {t('touchline.note')}
            </Text>
            <TeamIdHelp tone="inverse" />
          </YStack>
        </YStack>
        <Matchday />
        <YStack backgroundColor={palette.cream} padding={16} gap={8}>
          <Text fontWeight="700" fontSize={22} letterSpacing={-0.7} color={palette.ink}>
            {t('touchline.week')}
          </Text>
          <Text color={palette.ink} fontSize={15} lineHeight="21px">
            {t('touchline.week_copy')}
          </Text>
          <Text color={palette.slate} fontSize={13}>
            {t('touchline.disclaimer')}
          </Text>
          <Text marginTop={10} fontSize={11} color={palette.slate}>
            Not affiliated with the Premier League or Fantasy Premier League.
          </Text>
        </YStack>
      </YStack>
    </Screen>
  );
}
