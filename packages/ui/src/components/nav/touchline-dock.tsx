'use client';

import type { MouseEvent } from 'react';

import { Text, XStack, YStack } from 'tamagui';

import { useTranslation } from '@simplyfpl/i18n';

import { touchline } from '../../theme/touchline';

const ITEMS = [
  {
    href: '/',
    label: 'touchline.my_xi',
    path: 'M-12 -8H12V8H-12Z M0-8V8M-12-4H-8V4H-12M12-4H8V4H12M0-3.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7',
  },
  {
    href: '/leagues',
    label: 'touchline.leagues',
    path: 'M-7-10H7V-4Q7 4 0 5Q-7 4-7-4ZM-7-7H-11V-5Q-11 0-5 0M7-7H11V-5Q11 0 5 0M0 5V9M-5 10H5',
  },
  {
    href: '/#captain-what-if',
    label: 'touchline.what_if',
    path: 'M-10-5H10L5-10M10-5L5 0M10 5H-10L-5 10M-10 5L-5 0',
  },
  {
    href: '/frank',
    label: 'touchline.frank',
    path: 'M-4-9H-9V11H9V-9H4M-4-11H4V-6H-4ZM-4-1H4M-4 4H2',
  },
] as const;

function isCurrent(href: string, pathname: string) {
  if (href === '/leagues') return /^\/(?:leagues|rivals|h2h|press)(?:\/|$)/.test(pathname);
  return href === pathname;
}

export function TouchlineDock({ pathname }: { pathname: string }) {
  return (
    <XStack
      render="nav"
      data-testid="touchline-dock"
      display="none sm:flex"
      backgroundColor={touchline.ink}
      borderTopWidth={1}
      borderTopColor={touchline.slate}
      zIndex={100}
      style={{
        position: 'fixed',
        left: 0,
        right: 0,
        bottom: 0,
        paddingBottom: 'env(safe-area-inset-bottom)',
      }}
    >
      {ITEMS.map((item) => (
        <DockLink key={item.href} {...item} pathname={pathname} />
      ))}
    </XStack>
  );
}

function activateCaptain(event: MouseEvent<HTMLAnchorElement>, href: string, pathname: string) {
  if (
    href !== '/#captain-what-if' ||
    pathname !== '/' ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  )
    return;
  const button = document.getElementById('captain-what-if');
  if (!button) return;
  event.preventDefault();
  button.click();
}
function DockLink({ href, label, path, pathname }: (typeof ITEMS)[number] & { pathname: string }) {
  const { t } = useTranslation();
  const isActive = isCurrent(href, pathname);
  const color = isActive ? touchline.gold : touchline.cream;
  return (
    <YStack
      render={
        <a
          href={href}
          aria-current={isActive ? 'page' : undefined}
          onClick={(event) => activateCaptain(event, href, pathname)}
        />
      }
      flex={1}
      minHeight={64}
      gap={4}
      alignItems="center"
      justifyContent="center"
      borderTopWidth={3}
      borderTopColor={isActive ? touchline.gold : 'transparent'}
      backgroundColor={isActive ? touchline.slate : touchline.ink}
      cursor="pointer"
    >
      <svg width="26" height="24" viewBox="-14 -13 28 26" aria-hidden="true">
        <path
          d={path}
          stroke={color}
          fill="none"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <Text fontFamily="body" color={color} fontSize={13} fontWeight="700">
        {t(label)}
      </Text>
    </YStack>
  );
}
