'use client';

import { useEffect, useId, useState } from 'react';
import type { ReactNode } from 'react';

import { styled, Text, XStack, YStack } from 'tamagui';

import { t } from '@simplyfpl/i18n';

import { touchline } from '../../theme/touchline';
import { NavLinkBase } from './nav-link-base';
import { resolveMoreMenuKey } from './nav-overflow';
import type { NavLinkItem } from './nav-overflow';

const MenuRoot = styled(XStack, {
  position: 'relative',
  alignItems: 'center',
});

const MenuPanel = styled(YStack, {
  position: 'absolute',
  top: '100%',
  right: 0,
  marginTop: 6,
  minWidth: 160,
  padding: 4,
  gap: 1,
  zIndex: 300,
  backgroundColor: 'surface',
  borderWidth: 1,
  borderColor: 'border',
  borderRadius: '6',
});

const Chevron = styled(Text, {
  fontFamily: 'body',
  fontSize: 9,
});

interface NavMoreMenuProps {
  links: NavLinkItem[];
  extras?: ReactNode;
  retro?: boolean;
}

interface NavMoreMenuViewProps extends NavMoreMenuProps {
  open: boolean;
  menuId: string;
  buttonId: string;
  onToggle: () => void;
  onClose: () => void;
}

function isNodeTarget(target: EventTarget | null): target is Node {
  return typeof Node !== 'undefined' && target instanceof Node;
}

function focusElementById(id: string) {
  if (typeof document === 'undefined') return;
  document.getElementById(id)?.focus();
}

function activeHrefOf(links: NavLinkItem[]): string | null {
  return links.find((link) => link.active === true)?.href ?? null;
}

/**
 * The header's overflow menu. It follows the disclosure pattern for site
 * navigation: a real button toggles a list of ordinary links, so Tab walks
 * the links in document order and no arrow-key roving is needed.
 */
export function NavMoreMenu({ links, extras, retro = false }: NavMoreMenuProps) {
  const [isOpen, setOpen] = useState(false);
  const baseId = useId();
  const menuId = `${baseId}-more-menu`;
  const buttonId = `${baseId}-more-button`;
  const rootId = `${baseId}-more-root`;
  const activeHref = activeHrefOf(links);

  // Close on navigation: a new active route means the page changed underneath.
  useEffect(() => {
    setOpen(false);
  }, [activeHref]);

  // While open, listen at the document so the menu closes on Escape (focus
  // returns to the button), on a press outside it, and when Tab moves focus
  // past its last link. Blur alone misses outside presses in browsers that
  // never focus a button on click.
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return undefined;
    function isInsideMenu(target: EventTarget | null): boolean {
      const root = document.getElementById(rootId);
      return root !== null && isNodeTarget(target) && root.contains(target);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (resolveMoreMenuKey(event.key, true) !== 'close-and-focus-button') return;
      event.preventDefault();
      setOpen(false);
      focusElementById(buttonId);
    }
    function handleOutside(event: Event) {
      if (!isInsideMenu(event.target)) setOpen(false);
    }

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handleOutside);
    document.addEventListener('focusin', handleOutside);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handleOutside);
      document.removeEventListener('focusin', handleOutside);
    };
  }, [isOpen, rootId, buttonId]);

  return (
    <MenuRoot id={rootId}>
      <NavMoreMenuView
        links={links}
        extras={extras}
        retro={retro}
        open={isOpen}
        menuId={menuId}
        buttonId={buttonId}
        onToggle={() => setOpen((prev) => !prev)}
        onClose={() => setOpen(false)}
      />
    </MenuRoot>
  );
}

interface MoreButtonProps {
  retro: boolean;
  open: boolean;
  active: boolean;
  menuId: string;
  buttonId: string;
  onToggle: () => void;
}

function MoreButton({ retro, open, active, menuId, buttonId, onToggle }: MoreButtonProps) {
  return (
    <NavLinkBase
      render={
        <button
          type="button"
          id={buttonId}
          aria-expanded={open}
          aria-controls={open ? menuId : undefined}
        />
      }
      active={active}
      onPress={onToggle}
      backgroundColor={active ? 'border' : 'transparent'}
      {...(retro && !active ? { color: touchline.cream } : {})}
      paddingHorizontal={6}
      minHeight={40}
      justifyContent="center"
      borderWidth={0}
      display="flex"
      alignItems="center"
      gap={4}
    >
      {t('nav.more')}
      <Chevron aria-hidden display={retro ? 'flex sm:none' : 'flex'}>
        {open ? '▴' : '▾'}
      </Chevron>
    </NavLinkBase>
  );
}

interface MorePanelProps {
  extras?: ReactNode;
  links: NavLinkItem[];
  menuId: string;
  onClose: () => void;
}

function MorePanel({ links, menuId, onClose, extras }: MorePanelProps) {
  return (
    <MenuPanel
      id={menuId}
      style={{
        maxHeight: 'calc(100dvh - 74px)',
        overflowY: 'auto',
        width: extras ? 'min(320px, 92vw)' : undefined,
      }}
    >
      {links.map((link) => (
        <NavLinkBase
          key={link.href}
          render={
            <a
              href={link.href}
              role="link"
              aria-current={link.active === true ? 'page' : undefined}
            />
          }
          active={link.active === true}
          onPress={onClose}
          display="flex"
          paddingVertical={7}
        >
          {link.label}
        </NavLinkBase>
      ))}
      {extras}
    </MenuPanel>
  );
}

export function NavMoreMenuView({
  extras,
  retro = false,
  links,
  open,
  menuId,
  buttonId,
  onToggle,
  onClose,
}: NavMoreMenuViewProps) {
  return (
    <>
      <MoreButton
        retro={retro}
        open={open}
        active={activeHrefOf(links) !== null}
        menuId={menuId}
        buttonId={buttonId}
        onToggle={onToggle}
      />
      {open ? <MorePanel extras={extras} links={links} menuId={menuId} onClose={onClose} /> : null}
    </>
  );
}
