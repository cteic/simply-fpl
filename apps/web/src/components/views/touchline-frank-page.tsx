'use client';

import type { ReactNode } from 'react';

import { useTranslation } from '@simplyfpl/i18n';
import { Text, touchline, XStack, YStack } from '@simplyfpl/ui';

function TuesdayCover() {
  const { t } = useTranslation();
  return (
    <YStack
      position="relative"
      overflow="hidden"
      justifyContent="flex-end"
      minHeight="320px md:48vw"
      paddingTop={24}
      paddingBottom={10}
      borderBottomWidth={4}
      borderColor={touchline.night}
      backgroundColor={touchline.ink}
    >
      <img
        decoding="async"
        alt=""
        width="640"
        height="427"
        src="/touchline/frank-tuesday-640.webp"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          objectPosition: '43% 16%',
        }}
      />
      <Text
        render="h1"
        alignSelf="flex-start"
        maxWidth="95%"
        paddingLeft={16}
        paddingRight={30}
        paddingVertical={7}
        fontFamily="var(--font-touchline, Impact), Arial Narrow, sans-serif"
        fontStyle="italic"
        fontSize="36px sm:24px"
        lineHeight="40px sm:28px"
        fontWeight="900"
        color={touchline.ink}
        backgroundColor={touchline.paper}
        style={{ clipPath: 'polygon(0 0,100% 0,calc(100% - 14px) 100%,0 100%)' }}
      >
        {t('touchline.week')}
      </Text>
    </YStack>
  );
}

export function TouchlineFrankPage({
  gameweek,
  paper,
  children,
}: {
  gameweek: number | undefined;
  paper?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <YStack
      marginHorizontal="sm:-16px"
      marginTop="sm:-20px"
      backgroundColor={touchline.cream}
      data-testid="touchline-frank-page"
    >
      <TuesdayCover />
      {paper}
      {!paper || children ? (
        <YStack paddingHorizontal="26px sm:14px" paddingVertical={18}>
          {!paper ? (
            <XStack
              justifyContent="space-between"
              gap={8}
              borderBottomWidth={1}
              borderColor={touchline.ink}
              paddingBottom={9}
              marginBottom={18}
            >
              <Text fontSize={14} color={touchline.ink} fontWeight="700">
                {t('touchline.gaffer')}
              </Text>
              {gameweek !== undefined ? (
                <Text fontSize={14} color={touchline.ink} fontFamily="mono">
                  {t('league_table.col_gw')}
                  {gameweek}
                </Text>
              ) : null}
            </XStack>
          ) : null}
          {children}
        </YStack>
      ) : null}
    </YStack>
  );
}
