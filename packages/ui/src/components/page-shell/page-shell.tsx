'use client';

import type { ReactNode } from 'react';

import { styled, YStack } from 'tamagui';

const Shell = styled(YStack, {
  width: '100%',
  maxWidth: 960,
  marginHorizontal: 'auto',
  paddingHorizontal: '28px sm:16px',
  paddingTop: '32px sm:20px',
  paddingBottom: '100px sm:80px',
});

interface PageShellProps {
  children: ReactNode;
}

export function PageShell({ children }: PageShellProps) {
  return <Shell render="main">{children}</Shell>;
}
