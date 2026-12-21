'use client';

import Link from 'next/link';

import { useTranslation } from '@simplyfpl/i18n';
import { Text, XStack, YStack } from '@simplyfpl/ui';

import { FOOTER_LINKS } from './footer-links';

function FooterLinks() {
  const { t } = useTranslation();
  return (
    <XStack
      render="nav"
      aria-label={t('footer.nav_label')}
      gap={16}
      alignItems="center"
      flexWrap="wrap"
    >
      {FOOTER_LINKS.map((link) => (
        <Link key={link.href} href={link.href}>
          <Text fontFamily="body" fontSize={11} color="colorMuted hover:color" cursor="pointer">
            {link.labelKey ? t(link.labelKey) : link.label}
          </Text>
        </Link>
      ))}
    </XStack>
  );
}

export function AppFooter() {
  const { t } = useTranslation();
  return (
    <YStack
      render="footer"
      borderTopWidth={1}
      borderTopColor="border"
      borderStyle="solid"
      paddingVertical={24}
      paddingHorizontal="28px sm:16px"
    >
      <XStack
        maxWidth={960}
        width="100%"
        marginHorizontal="auto"
        alignItems="center"
        justifyContent="space-between"
        flexWrap="wrap"
        gap={12}
      >
        <Text fontFamily="body" fontSize={11} color="colorSubtle">
          {t('hero.disclaimer')}
        </Text>
        <FooterLinks />
      </XStack>
    </YStack>
  );
}
