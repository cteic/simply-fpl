import { describe, expect, it } from 'vitest';

import { H2H_PAIR_HINT_ATTRIBUTE, H2H_PAIR_HINT_SCRIPT } from './h2h-path-hint';

function runHint(pathname: string): boolean {
  const attributes = new Set<string>();
  const run = new Function('location', 'document', H2H_PAIR_HINT_SCRIPT);
  run({ pathname }, { documentElement: { setAttribute: (name: string) => attributes.add(name) } });
  return attributes.has(H2H_PAIR_HINT_ATTRIBUTE);
}

describe('head-to-head pair hint script', () => {
  it('marks the page for a usable pair of ids', () => {
    expect(runHint('/h2h/90000995/90098275')).toBe(true);
  });

  it('allows a trailing slash', () => {
    expect(runHint('/h2h/90000995/90098275/')).toBe(true);
  });

  it('leaves the bare page showing the invalid state', () => {
    expect(runHint('/h2h')).toBe(false);
    expect(runHint('/h2h/')).toBe(false);
  });

  it('rejects a pair that is not two different positive integers', () => {
    expect(runHint('/h2h/90000995/90000995')).toBe(false);
    expect(runHint('/h2h/0/90098275')).toBe(false);
    expect(runHint('/h2h/-4/90098275')).toBe(false);
    expect(runHint('/h2h/abc/90098275')).toBe(false);
  });

  it('ignores a path that is not a head-to-head pair', () => {
    expect(runHint('/')).toBe(false);
    expect(runHint('/h2h/90000995')).toBe(false);
    expect(runHint('/h2h/90000995/90098275/extra')).toBe(false);
  });

  it('does not throw when the document is unavailable', () => {
    const run = new Function('location', 'document', H2H_PAIR_HINT_SCRIPT);
    expect(() => run({ pathname: '/h2h/90000995/90098275' }, {})).not.toThrow();
  });
});
