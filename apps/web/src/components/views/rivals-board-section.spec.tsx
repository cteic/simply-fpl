import type { ReactNode } from 'react';

import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import type { FplEntryGameweekPicks, FplLeagueStanding } from '@simplyfpl/types';

import { RivalsBoardSection } from './rivals-board-section';
import type { RivalsBoardProps } from './rivals-board-section';

interface StubProps {
  children?: ReactNode;
}

interface HeaderStubProps {
  title?: ReactNode;
  meta?: string;
}

interface DifferentialsStubProps {
  rivalLabel: string;
  notice?: string;
}

vi.mock('@simplyfpl/ui', () => ({
  Card: ({ children }: StubProps) => <section>{children}</section>,
  DifferentialsPanel: ({ rivalLabel, notice }: DifferentialsStubProps) => (
    <section data-testid="differentials-panel">
      <span>vs {rivalLabel}</span>
      {notice ? <span data-testid="differentials-notice">{notice}</span> : null}
    </section>
  ),
  FNote: ({ children }: StubProps) => <footer>{children}</footer>,
  LeagueSwitcher: () => null,
  PageHeader: ({ title, meta }: HeaderStubProps) => (
    <header>
      <h1>{title}</h1>
      <span>{meta}</span>
    </header>
  ),
  PageShell: ({ children }: StubProps) => <main>{children}</main>,
  ProBanner: () => null,
  RivalCell: ({ managerName }: { managerName: string }) => <div>{managerName}</div>,
  RivalsWindowSelector: () => null,
  SectionHeader: ({ title }: { title: string }) => <h2>{title}</h2>,
  Text: ({ children }: StubProps) => <p>{children}</p>,
  XStack: ({ children }: StubProps) => <div>{children}</div>,
  YStack: ({ children }: StubProps) => <div>{children}</div>,
}));

function makeStanding(entry: number, playerName: string, rank: number): FplLeagueStanding {
  return {
    id: entry,
    entry,
    entry_name: `${playerName} XI`,
    player_name: playerName,
    rank,
    last_rank: rank,
    rank_sort: rank,
    total: 1000 - rank,
    event_total: 50,
  };
}

function makePicks(captain: number): FplEntryGameweekPicks {
  return {
    active_chip: null,
    automatic_subs: [],
    entry_history: {
      event: 12,
      points: 50,
      total_points: 600,
      rank: 1000,
      rank_sort: 1000,
      overall_rank: 500000,
      event_transfers: 0,
      event_transfers_cost: 0,
      points_on_bench: 4,
    },
    picks: [
      { element: captain, position: 1, multiplier: 2, is_captain: true, is_vice_captain: false },
    ],
  };
}

function visibleText(markup: string): string {
  return markup
    .replace(/<!--.*?-->/g, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function render(props: Partial<RivalsBoardProps> & Pick<RivalsBoardProps, 'standings'>): string {
  const user = props.standings.find((s) => s.entry === 100);
  if (!user) throw new Error('fixture needs the user standing');
  const userPicks = makePicks(1);
  return renderToString(
    <RivalsBoardSection
      leagueName="Test League"
      leagueSize={props.standings.length}
      isWholeLeague
      userEntryId={100}
      userStanding={user}
      rivalEntryIds={props.standings.filter((s) => s.entry !== 100).map((s) => s.entry)}
      picksMap={new Map([[100, userPicks]])}
      picksErrors={new Map()}
      userPicks={userPicks}
      liveGw={null}
      bootstrap={null}
      currentGw={12}
      activeLeagueId={314}
      isPro={false}
      visibleLeagueIds={[314]}
      hasHiddenLeagues={false}
      windowSize={5}
      windowOptions={[5]}
      onWindowSizeChange={() => {}}
      onLeagueSelect={() => {}}
      {...props}
    />
  );
}

describe('rivals differentials card when a rival picks request fails', () => {
  it('reports the failed rival instead of loading forever', () => {
    const markup = render({
      standings: [makeStanding(200, 'Bob Rival', 1), makeStanding(100, 'Me', 2)],
      picksErrors: new Map([[200, new Error('FPL API error: 404 Not Found')]]),
    });

    expect(markup).not.toContain('Loading rival picks');
    expect(markup).toContain('load picks for Bob Rival.');
  });

  it('compares against a rival that loaded and names the one that failed', () => {
    const markup = render({
      standings: [
        makeStanding(300, 'Cat Rival', 1),
        makeStanding(200, 'Bob Rival', 2),
        makeStanding(100, 'Me', 3),
      ],
      picksMap: new Map([
        [100, makePicks(1)],
        [300, makePicks(2)],
      ]),
      picksErrors: new Map([[200, new Error('FPL API error: 404 Not Found')]]),
    });

    expect(markup).not.toContain('Loading rival picks');
    const text = visibleText(markup);
    expect(text).toContain('vs Cat Rival');
    expect(text).toContain('load picks for Bob Rival.');
  });

  it('still shows loading while a rival request is in flight', () => {
    const markup = render({
      standings: [makeStanding(200, 'Bob Rival', 1), makeStanding(100, 'Me', 2)],
    });

    expect(markup).toContain('Loading rival picks');
  });

  it('shows the generic error when my own picks fail, not a rival name', () => {
    const markup = render({
      standings: [makeStanding(200, 'Bob Rival', 1), makeStanding(100, 'Me', 2)],
      picksMap: new Map(),
      userPicks: null,
      picksErrors: new Map([
        [100, new Error('FPL API error: 404 Not Found')],
        [200, new Error('FPL API error: 404 Not Found')],
      ]),
    });

    const text = visibleText(markup);
    expect(text).toContain('load picks right now.');
    expect(text).not.toContain('load picks for Bob Rival.');
  });
});
