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
      <h1>{title}</h1>
      <span>{meta}</span>
    </header>
  ),
  Text: ({ children }: StubProps) => <p>{children}</p>,
  YStack: ({ children, ...rest }: BranchStubProps) => <div {...rest}>{children}</div>,
}));

describe('head-to-head server render', () => {
  const markup = renderToString(<HeadToHeadView />);

  it('puts the invalid-URL state in the server HTML so it paints with it', () => {
    expect(markup).toContain('data-h2h-branch="invalid"');
    expect(markup).toContain('The URL needs two different positive integer team IDs');
  });

  it('puts the pair shell in the server HTML too, for the rewritten path', () => {
    expect(markup).toContain('data-h2h-branch="pair"');
  });

  it('leaves the matchup itself to the client', () => {
    expect(markup).not.toContain('data-testid="h2h-inner"');
  });
});
