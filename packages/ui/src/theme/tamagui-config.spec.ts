import { createElement } from 'react';

import { renderToString } from 'react-dom/server';
import { TamaguiProvider, Text, Theme } from 'tamagui';
import { describe, expect, it } from 'vitest';

import { config } from '../../tamagui.config';

function renderedColourRule(): string {
  const html = renderToString(
    createElement(
      TamaguiProvider,
      { config, defaultTheme: 'light' },
      createElement(Theme, { name: 'quiet' }, createElement(Text, { color: 'inverse' }, 'x'))
    )
  );
  return /\{color:var\([^)]*\)\}/.exec(html)?.[0] ?? '';
}

describe('Tamagui config', () => {
  // Tamagui 3 reads a colour token before a theme value of the same name, so a
  // token called `inverse` would pin the text white even in the quiet theme.
  it('resolves a theme role through the active theme', () => {
    expect(renderedColourRule()).toBe('{color:var(--inverse)}');
    expect(config.themes.stadium.inverse.val).toBe('#FFFFFF');
    expect(config.themes.quiet.inverse.val).toBe('#15201A');
  });

  // Tamagui 3 keeps theme values in root CSS variables named --t0, --t1 and so on.
  it('gives no colour token a name that overwrites those variables', () => {
    expect(Object.keys(config.tokens.color).filter((name) => /^t\d+$/.test(name))).toEqual([]);
  });
});
