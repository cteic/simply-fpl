import type { ReactNode } from 'react';

import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { HeadToHeadView } from './head-to-head-view';

interface StubProps {
  children?: ReactNode;
}

interface HeaderStubProps {
  title?: ReactNode;
  meta?: string;
}

interface BranchStubProps extends StubProps {
  'data-h2h-branch'?: string;
}

vi.mock('next/dynamic', () => ({
  default: () =>
    function HeadToHeadInnerStub() {
      return <div data-testid="h2h-inner" />;
    },
}));

vi.mock('@simplyfpl/ui', () => ({
  PageShell: ({ children }: StubProps) => <main>{children}</main>,
  PageHeader: ({ title, meta }: HeaderStubProps) => (
    <header>
      {typeof title === 'string' ? <h1>{title}</h1> : title}
      <span>{meta}</span>
    </header>
  ),
  Text: ({ children }: StubProps) => <p>{children}</p>,
  YStack: ({ children, ...rest }: BranchStubProps) => <div {...rest}>{children}</div>,
}));

describe('head-to-head server render', () => {
  const markup = renderToString(<HeadToHeadView />);

  function branch(name: string): string {
    const start = markup.indexOf(`data-h2h-branch="${name}"`);
    expect(start).toBeGreaterThan(-1);
    const next = markup.indexOf('data-h2h-branch="', start + 1);
    return next === -1 ? markup.slice(start) : markup.slice(start, next);
  }

  it('puts the invalid-URL state in the server HTML so it paints with it', () => {
    const invalid = branch('invalid');
    expect(invalid).toContain('Head to Head');
    expect(invalid).toContain('Invalid team IDs in URL');
    expect(invalid).toContain('The URL needs two different positive integer team IDs');
  });

  it('puts the pair shell in the server HTML too, for the rewritten path', () => {
    const pair = branch('pair');
    expect(pair).toContain('Head to Head');
    expect(pair).toContain('Loading');
  });

  it('serves one h1, because the hidden pair shell would otherwise add a second', () => {
    expect(markup.split('<h1').length - 1).toBe(1);
    expect(branch('invalid')).toContain('<h1');
  });

  it('leaves the matchup itself to the client', () => {
    expect(markup).not.toContain('data-testid="h2h-inner"');
  });
});
