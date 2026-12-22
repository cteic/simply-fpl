import type { ReactNode } from 'react';

import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { renderToString } from 'react-dom/server';
import { TamaguiProvider } from 'tamagui';
import { expect } from 'vitest';

import { LocaleProvider } from '@simplyfpl/i18n';
import {
  Nav,
  NavMoreMenuView,
  resolveMoreMenuKey,
  splitNavLinks,
  ThemePicker,
  TouchlineDock,
} from '@simplyfpl/ui';
import type { NavLinkItem } from '@simplyfpl/ui';
import config from '@simplyfpl/ui/tamagui.config';

import { buildNavLinks } from './nav-links';

const feature = await loadFeature('./src/components/nav-more-menu.feature');

const MENU_ID = 'more-menu';
const BUTTON_ID = 'more-button';

interface RenderedLink {
  href: string;
  label: string;
  tag: string;
}

function allFlagsOnLinks(): NavLinkItem[] {
  return buildNavLinks({
    hasEntry: true,
    prices: true,
    planner: true,
    scout: true,
    settings: true,
  });
}

function allFlagsOffLinks(): NavLinkItem[] {
  return buildNavLinks({ hasEntry: true, prices: false, planner: false, scout: false });
}

function markActive(links: NavLinkItem[], pathname: string): NavLinkItem[] {
  return links.map((link) => ({ ...link, active: pathname === link.href }));
}

function stripTags(html: string): string {
  return html.replace(/<[^>]*>/g, '').trim();
}

// Every anchor in the markup except the logo's home link.
function readLinks(markup: string): RenderedLink[] {
  const found: RenderedLink[] = [];
  for (const match of markup.matchAll(/<a\b([^>]*)>(.*?)<\/a>/g)) {
    const attrs = match[1] ?? '';
    const href = /href="([^"]*)"/.exec(attrs)?.[1] ?? '';
    if (href === '/') continue;
    found.push({ href, label: stripTags(match[2] ?? ''), tag: `<a${attrs}>` });
  }
  return found;
}

function readButtonTag(markup: string): string {
  return /<button\b[^>]*>/.exec(markup)?.[0] ?? '';
}

function renderThemed(node: ReactNode): string {
  return renderToString(
    <TamaguiProvider config={config} defaultTheme="stadium">
      {node}
    </TamaguiProvider>
  );
}

function renderHeader(links: NavLinkItem[]): string {
  return renderThemed(<Nav links={links} showAuthButton={false} />);
}

function renderOpenMenu(links: NavLinkItem[]): string {
  const { overflow } = splitNavLinks(links);
  return renderThemed(
    <NavMoreMenuView
      links={overflow}
      open
      menuId={MENU_ID}
      buttonId={BUTTON_ID}
      onToggle={() => undefined}
      onClose={() => undefined}
    />
  );
}

function linkByLabel(markup: string, label: string): RenderedLink | undefined {
  return readLinks(markup).find((link) => link.label === label);
}

function labelsOf(markup: string): string {
  return readLinks(markup)
    .map((link) => link.label)
    .join(', ');
}

describeFeature(feature, (f) => {
  f.Scenario(
    'Flags on, the overflow links move into the More menu',
    ({ Given, When, Then, And }) => {
      let links: NavLinkItem[] = [];
      let header = '';

      Given('every nav feature flag is on and a signed-in manager has a team', () => {
        links = allFlagsOnLinks();
      });
      When('the header renders', () => {
        header = renderHeader(links);
      });
      Then('the inline links are "Leagues, Prices, Planner, Scout"', () => {
        expect(labelsOf(header)).toBe('Leagues, Prices, Planner, Scout');
      });
      And('the header shows a More button', () => {
        expect(stripTags(header)).toContain('More');
        expect(readButtonTag(header)).toContain('aria-expanded="false"');
      });
      And('"Deadline" and "Settings" are not inline links', () => {
        expect(linkByLabel(header, 'Deadline')).toBeUndefined();
        expect(linkByLabel(header, 'Settings')).toBeUndefined();
      });
      And('the open More menu lists "Deadline, Settings"', () => {
        expect(labelsOf(renderOpenMenu(links))).toBe('Deadline, Settings');
      });
    }
  );

  f.Scenario('Flags off with few links, there is no More button', ({ Given, When, Then, And }) => {
    let links: NavLinkItem[] = [];
    let header = '';

    Given('every nav feature flag is off and a manager has a team', () => {
      links = allFlagsOffLinks();
    });
    When('the header renders', () => {
      header = renderHeader(links);
    });
    Then('the inline links are "Leagues"', () => {
      expect(labelsOf(header)).toBe('Leagues');
    });
    And('the header shows no More button', () => {
      expect(header).not.toContain('aria-expanded');
      expect(stripTags(header)).not.toContain('More');
    });
  });

  f.Scenario('The active route is marked inside the More menu', ({ Given, When, Then, And }) => {
    let links: NavLinkItem[] = [];
    let menu = '';

    Given('every nav feature flag is on and a signed-in manager has a team', () => {
      links = allFlagsOnLinks();
    });
    And('the current page is "/deadline"', () => {
      links = markActive(links, '/deadline');
    });
    When('the More menu is open', () => {
      menu = renderOpenMenu(links);
    });
    Then('the "Deadline" menu link is marked as the current page', () => {
      expect(linkByLabel(menu, 'Deadline')?.tag).toContain('aria-current="page"');
    });
    And('the "Settings" menu link is not marked as the current page', () => {
      expect(linkByLabel(menu, 'Settings')?.tag).not.toContain('aria-current');
    });
    And('the More button is styled as active', () => {
      const idle = renderOpenMenu(allFlagsOnLinks());
      expect(readButtonTag(menu)).not.toBe(readButtonTag(idle));
    });
  });

  f.Scenario('The More menu is keyboard accessible', ({ Given, When, Then, And }) => {
    let links: NavLinkItem[] = [];
    let header = '';
    let menu = '';

    Given('every nav feature flag is on and a signed-in manager has a team', () => {
      links = allFlagsOnLinks();
    });
    When('the header renders', () => {
      header = renderHeader(links);
    });
    Then('the More button is a button with aria-expanded "false"', () => {
      const button = readButtonTag(header);
      expect(button).toContain('type="button"');
      expect(button).not.toContain('aria-haspopup');
      expect(button).toContain('aria-expanded="false"');
    });
    When('the More menu is open', () => {
      menu = renderOpenMenu(links);
    });
    Then('the More button has aria-expanded "true" and controls the menu', () => {
      const button = readButtonTag(menu);
      expect(button).toContain('aria-expanded="true"');
      expect(button).toContain(`aria-controls="${MENU_ID}"`);
      expect(menu).toContain(`id="${MENU_ID}"`);
    });
    And('every menu entry is a link with an href, so Tab reaches it', () => {
      const entries = readLinks(menu);
      expect(entries.map((link) => link.href)).toEqual(['/deadline', '/settings']);
      for (const entry of entries) expect(entry.tag).not.toContain('tabindex="-1"');
    });
    And('pressing Escape closes the menu and returns focus to the More button', () => {
      expect(resolveMoreMenuKey('Escape', true)).toBe('close-and-focus-button');
      expect(resolveMoreMenuKey('Escape', false)).toBe('none');
    });
    And('pressing Tab keeps the browser default', () => {
      expect(resolveMoreMenuKey('Tab', true)).toBe('none');
    });
  });

  f.Scenario(
    'A team ID alone unlocks the Touchline shortcuts and theme switcher',
    ({ Given, When, Then, And }) => {
      const picker = <ThemePicker value="touchline" onSelect={() => undefined} />;
      let links: NavLinkItem[] = [];
      let markup = '';
      Given('a saved team without a signed-in session', () => {
        links = allFlagsOffLinks();
      });
      When('the Touchline header renders with a theme picker', () => {
        markup = renderThemed(
          <Nav links={links} showAuthButton={false} themePicker={picker} retro />
        );
      });
      Then('the header links home and offers More', () => {
        expect(markup).toContain('href="/"');
        expect(stripTags(markup)).toContain('SimplyFPL');
        expect(stripTags(markup)).toContain('More');
      });
      And('the dock highlights leagues while viewing rivals', () => {
        const dock = renderThemed(
          <LocaleProvider>
            <TouchlineDock pathname="/rivals/101" />
          </LocaleProvider>
        );
        expect(linkByLabel(dock, 'Leagues')?.tag).toContain('aria-current="page"');
        expect(linkByLabel(dock, 'Frank')?.href).toBe('/frank');
        expect(linkByLabel(dock, 'What if?')?.href).toBe('/#captain-what-if');
      });
      And('opening More exposes the current theme and three alternatives', () => {
        const menu = renderThemed(
          <NavMoreMenuView
            links={[]}
            extras={picker}
            retro
            open
            menuId={MENU_ID}
            buttonId={BUTTON_ID}
            onToggle={() => undefined}
            onClose={() => undefined}
          />
        );
        expect(menu).toContain('theme-option-touchline-selected');
        for (const name of ['quiet', 'bold', 'stadium'])
          expect(menu).toContain('theme-option-' + name);
      });
    }
  );
});
