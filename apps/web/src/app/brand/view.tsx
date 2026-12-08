'use client';

import type { ReactNode } from 'react';

import { Logo, Text, XStack, YStack } from '@simplyfpl/ui';

const SWATCHES = [
  { name: 'GK', hex: '#FEF3C7' },
  { name: 'DEF', hex: '#DBEAFE' },
  { name: 'MID', hex: '#DCFCE7' },
  { name: 'FWD', hex: '#FCE7F3' },
  { name: 'brand', hex: '#0F766E' },
];

interface BrandSectionProps {
  label: string;
  children: ReactNode;
}

function BrandSection({ label, children }: BrandSectionProps) {
  return (
    <YStack gap={16}>
      <Text fontFamily="$body" fontSize={11} fontWeight="600" color="$colorMuted">
        {label}
      </Text>
      {children}
    </YStack>
  );
}

interface SwatchTileProps {
  name: string;
  hex: string;
}

function SwatchTile({ name, hex }: SwatchTileProps) {
  return (
    <YStack gap={8} alignItems="center">
      <YStack
        width={80}
        height={80}
        backgroundColor={hex}
        borderRadius={8}
        borderWidth={1}
        borderColor="$border"
      />
      <Text fontFamily="$mono" fontSize={11} color="$colorMuted">
        {name}
      </Text>
      <Text fontFamily="$mono" fontSize={10} color="$colorSubtle">
        {hex}
      </Text>
    </YStack>
  );
}

function BrandHeader() {
  return (
    <YStack gap={8}>
      <Text fontFamily="$body" fontSize={28} fontWeight="600" color="$color">
        Brand smoke test
      </Text>
      <Text fontFamily="$body" fontSize={14} color="$colorMuted">
        Eyeball check: does the brand accent coexist with the position-shirt palette on the warm
        neutral bg?
      </Text>
    </YStack>
  );
}

function IllustrativeMarks() {
  return (
    <>
      <XStack gap={28} alignItems="flex-end">
        <img src="/brand/simplyfpl-mark.svg" alt="SimplyFPL" width={40} height={40} />
        <img src="/brand/simplyfpl-mark.svg" alt="SimplyFPL" width={64} height={64} />
        <img src="/brand/simplyfpl-mark.svg" alt="SimplyFPL" width={96} height={96} />
      </XStack>
      <XStack gap={12} alignItems="center" marginTop={8}>
        <img src="/brand/simplyfpl-mark.svg" alt="SimplyFPL" width={44} height={44} />
        <Logo size="lg" />
      </XStack>
    </>
  );
}

export function BrandSmokeTestView() {
  return (
    <YStack padding={48} gap={48} backgroundColor="$background" minHeight="100vh">
      <BrandHeader />

      <BrandSection label="WORDMARK">
        <YStack gap={20}>
          <Logo size="sm" />
          <Logo size="md" />
          <Logo size="lg" />
        </YStack>
      </BrandSection>

      <BrandSection label="MARK">
        <XStack gap={24} alignItems="center">
          <Logo variant="mark" size="sm" />
          <Logo variant="mark" size="md" />
          <Logo variant="mark" size="lg" />
        </XStack>
      </BrandSection>

      <BrandSection label="ILLUSTRATIVE MARK">
        <IllustrativeMarks />
      </BrandSection>

      <BrandSection label="COEXISTENCE — POSITION SHIRTS + BRAND ACCENT">
        <XStack gap={12}>
          {SWATCHES.map((s) => (
            <SwatchTile key={s.name} name={s.name} hex={s.hex} />
          ))}
        </XStack>
      </BrandSection>

      <BrandSection label="INVERSE TONE (DARK SURFACE)">
        <YStack
          padding={32}
          backgroundColor="$color"
          borderRadius={12}
          gap={16}
          alignItems="flex-start"
        >
          <Logo size="md" tone="inverse" />
          <Logo variant="mark" size="lg" tone="inverse" />
          <img src="/brand/simplyfpl-mark.svg" alt="SimplyFPL" width={64} height={64} />
        </YStack>
      </BrandSection>
    </YStack>
  );
}
