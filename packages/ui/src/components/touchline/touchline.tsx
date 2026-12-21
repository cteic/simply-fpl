'use client';

import type { ReactNode } from 'react';

import { Text, XStack, YStack } from 'tamagui';

import { useTranslation } from '@simplyfpl/i18n';

import { touchline as color } from '../../theme';
import { Artwork, CONDENSED } from './artwork';

interface TitleProps {
  title: string;
  meta?: string | undefined;
  actions?: ReactNode;
}

export function TouchlineTitle({ title, meta, actions }: TitleProps) {
  return (
    <XStack
      position="relative"
      zIndex={0}
      overflow="hidden"
      alignItems="center"
      justifyContent="space-between"
      backgroundColor={color.night}
      borderBottomWidth={2}
      borderColor={color.deep}
      minHeight={68}
      paddingVertical={10}
      paddingHorizontal={12}
      gap={8}
    >
      <Artwork name="ground" />
      <YStack flex={1} minWidth={0} gap={2}>
        <Text
          role="heading"
          numberOfLines={2}
          fontFamily={CONDENSED}
          fontWeight="900"
          fontStyle="italic"
          color={color.gold}
          fontSize={28}
          lineHeight="32px"
          letterSpacing={-0.8}
        >
          {title}
        </Text>
        {meta ? (
          <Text color={color.cream} fontSize={12} fontWeight="600">
            {meta}
          </Text>
        ) : null}
      </YStack>
      {actions}
    </XStack>
  );
}

interface ButtonProps {
  label: string;
  active: boolean;
  onPress: () => void;
}

export function TouchlineButton({ label, active, onPress }: ButtonProps) {
  const hi = active ? color.deep : color.snow;
  const lo = active ? color.pale : color.slate;
  return (
    <XStack
      render="button"
      role="button"
      aria-pressed={active}
      onPress={onPress}
      cursor="pointer"
      alignItems="center"
      justifyContent="center"
      minHeight={44}
      backgroundColor={active ? color.slate : color.pale}
      paddingHorizontal={10}
      paddingVertical={5}
      borderWidth={2}
      borderTopColor={hi}
      borderLeftColor={hi}
      borderBottomColor={lo}
      borderRightColor={lo}
    >
      <Text
        fontFamily="body"
        fontWeight="700"
        fontSize={13}
        color={active ? color.gold : color.night}
      >
        {label}
      </Text>
    </XStack>
  );
}

interface FrankProps {
  note: string;
  onPress?: (() => void) | undefined;
  celebrate?: boolean | undefined;
}

function FrankHeading({ onPress }: Pick<FrankProps, 'onPress'>) {
  const { t } = useTranslation();
  return (
    <XStack alignItems="center" flexWrap="wrap" gap={8}>
      <Text
        fontFamily={CONDENSED}
        fontWeight="900"
        fontStyle="italic"
        fontSize={22}
        lineHeight="26px"
        color={color.ink}
      >
        {t('touchline.frank')}
      </Text>
      <Text fontSize={12} fontWeight="700" color={color.ink}>
        {t('touchline.gaffer')}
      </Text>
      {onPress ? (
        <Text marginLeft="auto" fontSize={23} color={color.ink}>
          ›
        </Text>
      ) : null}
    </XStack>
  );
}

export function TouchlineFrank({ note, onPress, celebrate }: FrankProps) {
  const action = onPress
    ? { render: 'button' as const, role: 'button' as const, onPress, cursor: 'pointer' as const }
    : {};
  return (
    <XStack
      {...action}
      width="100%"
      alignItems="stretch"
      minHeight={118}
      backgroundColor={color.paper}
      borderColor={color.deep}
      borderTopWidth={2}
      borderBottomWidth={2}
    >
      <YStack
        position="relative"
        width="32%"
        maxWidth={170}
        overflow="hidden"
        backgroundColor={color.amber}
        borderRightWidth={2}
        borderColor={color.deep}
      >
        <Artwork name={celebrate ? 'frank-celebrates' : 'frank-touchline'} />
      </YStack>
      <YStack flex={1} minWidth={0} justifyContent="center" padding={12} gap={6}>
        <FrankHeading onPress={onPress} />
        <Text
          fontFamily="body"
          fontSize={14}
          lineHeight="19px"
          fontWeight="700"
          textAlign="left"
          color={color.ink}
        >
          {note}
        </Text>
      </YStack>
    </XStack>
  );
}
