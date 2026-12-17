import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { config } from '@simplyfpl/ui/tamagui.config';

const GLOBALS_CSS = fileURLToPath(new URL('../app/globals.css', import.meta.url));

function rootVariables(css: string): Set<string> {
  const names = new Set<string>();
  for (const block of css.matchAll(/(?<=^|})\s*:root\s*\{([^}]*)\}/g)) {
    for (const name of (block[1] ?? '').matchAll(/(--[\w-]+)\s*:/g)) {
      if (name[1]) names.add(name[1]);
    }
  }
  return names;
}

const DESIGN_SYSTEM_VARS = ['--background', '--positive', '--brand', '--inverse'];

describe('tamagui design-system CSS', () => {
  it('emits the theme CSS variables that token colours resolve against', () => {
    const css = config.getCSS();

    for (const cssVar of DESIGN_SYSTEM_VARS) {
      expect(css).toContain(cssVar);
    }
  });

  it('resolves theme variables to real token values, not black', () => {
    const css = config.getCSS();

    expect(css).toMatch(/--background:\s*var\(--c-bg\)/);
    expect(css).toMatch(/--c-bg:\s*#F6F7F4/i);
  });

  it('keeps the design system out of the per-request atomic styles', () => {
    const atomicOnly = config.getCSS({ exclude: 'design-system' });

    for (const cssVar of DESIGN_SYSTEM_VARS) {
      expect(atomicOnly).not.toContain(cssVar);
    }
  });

  // <body> sits outside every theme wrapper, so only variables set on :root
  // reach it. A theme-scoped name such as --bg leaves the rule invalid.
  it('paints the page body with variables that are set on the root', () => {
    const globals = readFileSync(GLOBALS_CSS, 'utf8');
    const bodyRule = /(?:^|\n)body\s*\{([^}]*)\}/.exec(globals)?.[1] ?? '';
    const used = [...bodyRule.matchAll(/var\((--[\w-]+)/g)].flatMap((m) => (m[1] ? [m[1]] : []));
    const defined = rootVariables(config.getCSS());

    expect(used.length).toBeGreaterThan(0);
    for (const name of used) {
      expect(defined, `${name} is not set on :root`).toContain(name);
    }
  });
});
