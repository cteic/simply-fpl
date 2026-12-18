'use client';

import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';

import { Text, XStack, YStack } from 'tamagui';

import { t } from '@simplyfpl/i18n';

import { Button } from '../button';

const FOCUSABLE_SELECTOR = 'a[href], button';
const PRIVACY_HREF = '/privacy';

interface AnalyticsConsentBannerProps {
  onAccept: () => void;
  onDecline: () => void;
}

function wrapTarget(
  focusable: HTMLElement[],
  idx: number,
  isBackward: boolean
): HTMLElement | undefined {
  if (isBackward) {
    return idx <= 0 ? focusable[focusable.length - 1] : undefined;
  }
  return idx === focusable.length - 1 || idx === -1 ? focusable[0] : undefined;
}

function wrapTabFocus(event: KeyboardEvent, container: HTMLDivElement | null): void {
  const focusable = Array.from(container?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR) ?? []);
  if (focusable.length === 0) return;

  const idx = focusable.findIndex((button) => button === document.activeElement);
  const target = wrapTarget(focusable, idx, event.shiftKey);
  if (target === undefined) return;
  event.preventDefault();
  target.focus();
}

function useConsentFocusTrap(
  containerRef: RefObject<HTMLDivElement | null>,
  onDecline: () => void
): void {
  useEffect(() => {
    const buttons = Array.from(containerRef.current?.querySelectorAll('button') ?? []);
    buttons[0]?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onDecline();
        return;
      }
      if (event.key !== 'Tab') return;
      wrapTabFocus(event, containerRef.current);
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [containerRef, onDecline]);
}

function ConsentBannerContent({ onAccept, onDecline }: AnalyticsConsentBannerProps) {
  return (
    <XStack
      backgroundColor="surface"
      borderTopWidth={1}
      borderTopColor="border"
      paddingHorizontal="28px sm:16px"
      paddingVertical={14}
      alignItems="center sm:flex-start"
      justifyContent="space-between"
      gap={16}
      flexDirection="row sm:column"
    >
      <YStack testID="analytics-consent-body" flex={1} flexBasis="0px sm:auto" gap={2}>
        <Text fontFamily="body" fontSize={12} color="colorMuted" lineHeight="18px">
          {t('analytics_consent.body')}{' '}
          <Text
            render={<a href={PRIVACY_HREF} />}
            fontFamily="body"
            fontSize={12}
            color="colorMuted"
            textDecorationLine="underline"
            cursor="pointer"
          >
            {t('footer.privacy')}
          </Text>
        </Text>
      </YStack>
      <XStack gap={8} flexShrink={0}>
        <Button tone="ghost" size="sm" onPress={onDecline}>
          {t('analytics_consent.cta_decline')}
        </Button>
        <Button tone="primary" size="sm" onPress={onAccept}>
          {t('analytics_consent.cta_accept')}
        </Button>
      </XStack>
    </XStack>
  );
}

export function AnalyticsConsentBanner({ onAccept, onDecline }: AnalyticsConsentBannerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  useConsentFocusTrap(containerRef, onDecline);

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="false"
      aria-label={t('analytics_consent.aria_label')}
      aria-live="polite"
      style={{ position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 9999 }}
    >
      <ConsentBannerContent onAccept={onAccept} onDecline={onDecline} />
    </div>
  );
}
