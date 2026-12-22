'use client';

import type { ReactNode } from 'react';

import { styled, Text, XStack } from 'tamagui';

import { t, useTranslation } from '@simplyfpl/i18n';

import { touchline } from '../../theme/touchline';
import { Button } from '../button';
import { Logo } from '../logo';
import { NavLinkBase } from './nav-link-base';
import { NavMoreMenu } from './nav-more-menu';
import { splitNavLinks } from './nav-overflow';
import type { NavLinkItem } from './nav-overflow';

const Bar = styled(XStack, {
  zIndex: 200,
  backgroundColor: 'rgba(246,247,244,0.86)',
  backdropFilter: 'blur(18px)',
  borderBottomWidth: 1,
  borderBottomColor: 'border',
  alignItems: 'center',
  justifyContent: 'center',
  height: 54,
});

// Inner content is constrained to PageShell's max-width (960) and centered,
// so the logo + links line up with the page content rather than running
// full-bleed to the viewport edges on wide screens.
const Inner = styled(XStack, {
  width: '100%',
  maxWidth: 960,
  height: '100%',
  alignItems: 'center',
  justifyContent: 'space-between',
  paddingHorizontal: '28px sm:16px',
});

const Left = styled(XStack, {
  alignItems: 'center',
  gap: '26px sm:14px',
});

const Right = styled(XStack, {
  alignItems: 'center',
  gap: 9,
});

const NavLinks = styled(XStack, {
  gap: 1,
});

const HideOnMobile = styled(XStack, {
  display: 'sm:none',
});

const ShowOnMobile = styled(XStack, {
  display: 'none sm:flex',
});

const STICKY_STYLE = { position: 'sticky' as const, top: 0 };

interface NavProps {
  links: NavLinkItem[];
  statusPill?: ReactNode;
  signInHref?: string;
  onSignOut?: () => void;
  showAuthButton?: boolean;
  rightAction?: ReactNode;
  themePicker?: ReactNode;
  marketing?: boolean;
  retro?: boolean;
}

interface NavLeftProps {
  links: NavLinkItem[];
}

function NavLeft({ links }: NavLeftProps) {
  const { inline, overflow } = splitNavLinks(links);
  return (
    <Left>
      <HideOnMobile>
        <Logo href="/" variant="lockup" />
      </HideOnMobile>
      <ShowOnMobile>
        <Logo href="/" variant="mark" />
      </ShowOnMobile>
      <NavLinks>
        {inline.map((link) => (
          <NavLinkBase
            key={link.href}
            render={<a href={link.href} role="link" />}
            active={link.active === true}
          >
            {link.label}
          </NavLinkBase>
        ))}
        {overflow.length > 0 ? <NavMoreMenu links={overflow} /> : null}
      </NavLinks>
    </Left>
  );
}

interface NavAuthButtonProps {
  retro?: boolean;
  signInHref: string;
  onSignOut: (() => void) | undefined;
}

function NavAuthButton({ signInHref, onSignOut, retro = false }: NavAuthButtonProps) {
  const isSignedIn = typeof onSignOut === 'function';
  return (
    <HideOnMobile backgroundColor={retro ? touchline.cream : 'transparent'} borderRadius="3">
      {isSignedIn ? (
        <Button tone="ghost" size="md" onPress={onSignOut}>
          {t('nav.sign_out')}
        </Button>
      ) : (
        <Button
          tone="ghost"
          size="md"
          onPress={() => {
            window.location.href = signInHref;
          }}
        >
          {t('nav.sign_in')}
        </Button>
      )}
    </HideOnMobile>
  );
}

function CompactBrand({
  links,
  retro,
  marketing,
}: {
  links: NavLinkItem[];
  retro: boolean;
  marketing: boolean;
}) {
  return (
    <XStack alignItems="center" gap="18px sm:6px" flexShrink={1}>
      {retro ? (
        <Logo href="/" variant="lockup" tone="touchline" size={marketing ? 'md' : 'sm'} />
      ) : (
        <>
          <HideOnMobile>
            <Logo href="/" variant="lockup" />
          </HideOnMobile>
          <ShowOnMobile>
            <Logo href="/" variant="mark" />
          </ShowOnMobile>
        </>
      )}
      {links
        .filter((link) => link.href === '/leagues')
        .map((link) => (
          <XStack key={link.href} display={retro ? 'flex sm:none' : 'flex'}>
            <NavLinkBase
              render={
                <a href={link.href} role="link" aria-current={link.active ? 'page' : undefined} />
              }
              active={link.active === true}
              {...(retro
                ? {
                    color: touchline.cream,
                    backgroundColor: touchline.ink,
                    fontWeight: '700' as const,
                  }
                : {})}
            >
              {link.label}
            </NavLinkBase>
          </XStack>
        ))}
    </XStack>
  );
}

function NavContext({ marketing, statusPill }: Pick<NavProps, 'marketing' | 'statusPill'>) {
  if (!marketing) return statusPill;
  return <MarketingLinks />;
}

function MarketingLinks() {
  const { t: translate } = useTranslation();
  const links = [
    { href: '#matchday', label: translate('touchline.matchday') },
    { href: '#what-if', label: translate('touchline.what_if') },
    { href: '#frank', label: translate('touchline.frank') },
    { href: '/replay', label: translate('touchline.replay') },
  ];
  return (
    <XStack display="flex md:none" alignItems="center" gap={24}>
      {links.map(({ href, label }) => (
        <Text
          key={href}
          render={<a href={href} />}
          fontFamily="body"
          fontWeight="700"
          fontSize={15}
          color={touchline.cream}
          paddingVertical={12}
        >
          {label}
        </Text>
      ))}
    </XStack>
  );
}

function gutter(isMarketing: boolean) {
  return isMarketing ? MARKETING_GUTTER : APP_GUTTER;
}
const MARKETING_GUTTER = { maxWidth: 1800, paddingHorizontal: '5vw md:20px' };
const APP_GUTTER = { paddingHorizontal: '24px sm:10px' };

export function Nav({
  links,
  statusPill,
  signInHref = '/login',
  onSignOut,
  showAuthButton = true,
  rightAction,
  themePicker,
  retro = false,
  marketing = false,
}: NavProps) {
  if (themePicker) {
    return (
      <Bar
        render="nav"
        style={STICKY_STYLE}
        backgroundColor={retro ? touchline.ink : 'background'}
        borderBottomColor={retro ? touchline.slate : 'border'}
      >
        <Inner {...gutter(marketing)}>
          <CompactBrand links={links} retro={retro} marketing={marketing} />
          <Right gap="8px sm:4px">
            <NavContext marketing={marketing} statusPill={statusPill} />
            <NavMoreMenu
              links={links.filter((link) => link.href !== '/leagues')}
              retro={retro}
              extras={themePicker}
            />
            {showAuthButton ? (
              <NavAuthButton retro={retro} signInHref={signInHref} onSignOut={onSignOut} />
            ) : null}
            {rightAction}
          </Right>
        </Inner>
      </Bar>
    );
  }
  return (
    <Bar render="nav" style={STICKY_STYLE}>
      <Inner>
        <NavLeft links={links} />
        <Right>
          {statusPill}
          {showAuthButton ? <NavAuthButton signInHref={signInHref} onSignOut={onSignOut} /> : null}
          {rightAction}
        </Right>
      </Inner>
    </Bar>
  );
}
