'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { theme as themeFeature } from '@simplyfpl/features';
import { useTranslation } from '@simplyfpl/i18n';
import { Text, XStack, YStack } from '@simplyfpl/ui';

import { useSavedEntryId } from '@/lib/saved-entry-id';

import { FOOTER_LINKS } from './footer-links';

const { useThemeMode } = themeFeature;

function FooterLinks() {
  const { t } = useTranslation();
  return (
    <XStack
      render="nav"
      aria-label={t('footer.nav_label')}
      gap={16}
      alignItems="center"
      flexWrap="wrap"
      maxWidth="100%"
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
  const { theme } = useThemeMode();
  const entryId = useSavedEntryId();
  const pathname = usePathname();
  const isMarketing = theme === 'touchline' && pathname === '/' && entryId === null;
  const hasDock = theme === 'touchline' && entryId !== null;
  return (
    <YStack
      render="footer"
      borderTopWidth={1}
      borderTopColor="border"
      borderStyle="solid"
      paddingTop={24}
      paddingBottom={hasDock ? '24px sm:108px' : 24}
      paddingHorizontal={isMarketing ? 0 : '28px sm:16px'}
    >
      <XStack
        maxWidth={isMarketing ? 1800 : 960}
        paddingHorizontal={isMarketing ? '5vw md:20px' : 0}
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
