import type { ReactNode } from 'react';

import { touchline as color, Text, XStack, YStack } from '@simplyfpl/ui';

export function Kicker({ children, dark = false }: { children: ReactNode; dark?: boolean }) {
  return (
    <XStack alignItems="center" gap={12}>
      <XStack gap={3} style={{ transform: 'skewX(-19deg)' }} aria-hidden>
        {[dark ? color.mint : color.grass, color.amber, color.ochre].map((ink) => (
          <YStack key={ink} width={9} height={21} backgroundColor={ink} />
        ))}
      </XStack>
      <Text
        fontFamily="body"
        fontWeight="700"
        fontSize={15}
        flexShrink={1}
        color={dark ? color.cream : color.ink}
      >
        {children}
      </Text>
    </XStack>
  );
}

export function Paragraph({ children, dark = false }: { children: ReactNode; dark?: boolean }) {
  return (
    <Text
      render="p"
      fontFamily="body"
      fontSize="19px sm:16px"
      lineHeight="27px sm:23px"
      fontWeight="500"
      maxWidth={565}
      color={dark ? color.snow : color.ink}
    >
      {children}
    </Text>
  );
}

export function SectionLink({
  href,
  children,
  dark = false,
}: {
  href: string;
  children: ReactNode;
  dark?: boolean;
}) {
  return (
    <Text
      render={<a href={href} />}
      fontWeight="700"
      fontSize={16}
      color={dark ? color.mint : color.ink}
      paddingVertical={12}
      alignSelf="flex-start"
      textDecorationLine="underline"
    >
      {children} →
    </Text>
  );
}
