import { renderToStaticMarkup } from 'react-dom/server';
import { TamaguiProvider } from 'tamagui';
import { describe, expect, it, vi } from 'vitest';

import { LocaleProvider } from '@simplyfpl/i18n';
import { Nav, TouchlineTitle } from '@simplyfpl/ui';
import config from '@simplyfpl/ui/tamagui.config';

import { HeroPreSaveView } from './hero-presave-view';
import { goalExample } from './touchline-example';
import { Matchday } from './touchline-tour';

vi.mock('next/dynamic', () => ({ default: () => () => null }));
vi.mock('@/lib/feature-flags', () => ({ IS_FRANK_ONDEMAND_ENABLED: false }));
function programme() {
  return renderToStaticMarkup(
    <TamaguiProvider config={config} defaultTheme="touchline">
      <LocaleProvider>
        <Nav links={[]} themePicker={<span />} retro marketing showAuthButton={false} />
        <HeroPreSaveView />
        <Matchday />
      </LocaleProvider>
    </TamaguiProvider>
  );
}

describe('Touchline programme', () => {
  it('starts with one usable team ID field and never presents the display fixture as a live entry', () => {
    const markup = programme();
    expect(markup).toContain('Who gets the armband?');
    expect(markup.match(/<input\b/g)).toHaveLength(1);
    expect(markup).toContain('for="touchline-id"');
    expect(markup).toContain('id="touchline-id"');
    expect(markup).toContain('type="submit"');
    expect(markup).toContain('Demo numbers');
    expect(markup).toContain('Demo picks');
    expect(markup.match(/Frank is an AI and can be wrong/g)).toHaveLength(1);
    expect(markup).not.toContain('Ask Frank');
    expect(markup).toContain('href="/replay"');
    expect(markup).toContain('href="/frank"');
  });
  it('links each programme section to a unique destination and replay to its page', () => {
    const markup = programme();
    const nav = markup.split('</nav>')[0];
    for (const id of ['matchday', 'what-if', 'frank']) {
      expect(nav).toContain(`href="#${id}"`);
      expect(markup.split(` id="${id}"`)).toHaveLength(2);
    }
    expect(nav).toContain('href="/replay"');
  });
  it('keeps the team title, score and match notes at readable line heights', () => {
    const markup =
      programme() +
      renderToStaticMarkup(
        <TamaguiProvider config={config} defaultTheme="touchline">
          <TouchlineTitle title="Test XI" />
        </TamaguiProvider>
      );
    const used = new Set(markup.split(/[\s"]/));
    const heights = Array.from(
      config.getCSS().matchAll(/\.([\w-]+)\s*\{\s*line-height:\s*([^;}]+)/g)
    )
      .filter((match) => used.has(match[1] ?? ''))
      .map((match) => match[2]);
    expect(heights).toContain('32px');
    expect(heights).not.toContainEqual(expect.stringMatching(/^\d{2,}$/));
  });
  it('offers a still, user-stepped goal example and a separate captain comparison', () => {
    const markup = programme();
    expect(markup).toContain('71′ Before the goal');
    expect(markup).toContain('72′ After the goal');
    expect(markup).toContain('Pause motion');
    expect(markup).not.toMatch(/aria-pressed="[a-z]+"[^>]*>Pause motion/);
    expect(markup).toContain('442,800');
    expect(markup).toContain('412,300');
    expect(markup).toContain('Marlow');
    expect(markup).toContain('Ives');
  });
  it('keeps projected points and the position in sync in both directions', () => {
    const before = goalExample(false);
    const after = goalExample(true);
    expect(after.gw - before.gw).toBe(8);
    expect(before.rank - after.rank).toBe(30500);
    expect(before.rows.map((r) => r.total)).toEqual([1099, 1094, 1088]);
    expect(after.rows.map((r) => r.total)).toEqual([1099, 1096, 1094]);
    expect(after.rows.find((r) => r.team === 'Corner Club')?.gap).toBe(-2);
    expect(before.position).toBe(3);
    expect(after.position).toBe(2);
    expect(goalExample(false)).toEqual(before);
  });
});
