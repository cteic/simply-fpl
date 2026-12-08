'use client';

import { useEffect, useState } from 'react';

import { usePathname, useRouter } from 'next/navigation';

import { auth, liveRank } from '@simplyfpl/features';
import { getCurrentGameweek, getGameweekPhase, getNextDeadline } from '@simplyfpl/fpl-client';
import { LiveStatusPill, Nav } from '@simplyfpl/ui';

import {
  IS_AUTH_ENABLED,
  IS_PLANNER_ENABLED,
  IS_PRICES_ENABLED,
  IS_SCOUT_ENABLED,
} from '@/lib/feature-flags';
import { setSavedEntryId, useSavedEntryId } from '@/lib/saved-entry-id';
import { useBootstrap } from '@/queries/fpl';

import { buildLiveLabel, buildNavLinks } from './nav-links';

const { useAuth } = auth;
const { useCountdown, useLiveAgoMs, useLiveRankEstimate, useLiveSnapshot } = liveRank;

function useIsMounted(): boolean {
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  return isMounted;
}

interface DeadlineInput {
  isMounted: boolean;
  nextDeadline: { event: number } | null;
  countdown: { label: string | null; isPast: boolean };
}

function buildDeadlineProps({ isMounted, nextDeadline, countdown }: DeadlineInput) {
  if (!isMounted || !nextDeadline || !countdown.label || countdown.isPast) return {};
  return { deadlineLabel: `GW${nextDeadline.event}`, deadlineCountdown: countdown.label };
}

function useNavLinks(entryId: number | null, hasSession: boolean) {
  const pathname = usePathname() ?? '/';
  const baseLinks = buildNavLinks({
    hasEntry: entryId !== null,
    prices: IS_PRICES_ENABLED,
    planner: IS_PLANNER_ENABLED,
    scout: IS_SCOUT_ENABLED,
  });
  const allLinks =
    IS_AUTH_ENABLED && hasSession
      ? [...baseLinks, { label: 'Settings', href: '/settings' }]
      : baseLinks;

  return allLinks.map((link) => {
    const isActive = pathname === link.href || pathname.startsWith(`${link.href}/`);
    return { ...link, active: isActive };
  });
}

interface LiveEstimate {
  liveRank?: number | null;
  movement?: number | null;
  direction?: 'up' | 'down' | 'flat' | null;
}

interface PillStateInput {
  isMounted: boolean;
  entryId: number | null;
  agoMs: number | null;
  estimate: LiveEstimate | null | undefined;
}

function buildPillState({ isMounted, entryId, agoMs, estimate }: PillStateInput) {
  if (!isMounted) {
    return { agoMs: null, rank: null, movement: null, direction: null, teamId: null };
  }
  const liveRankValue = estimate?.liveRank ?? null;
  return {
    agoMs,
    rank: entryId !== null ? liveRankValue : null,
    movement: estimate?.movement ?? null,
    direction: estimate?.direction ?? null,
    teamId: entryId,
  };
}

function NavStatusPill({ entryId }: { entryId: number | null }) {
  const router = useRouter();
  const isMounted = useIsMounted();

  function handleDeselectTeam() {
    setSavedEntryId(null);
    router.push('/?clear=1');
  }

  const { data: bootstrap } = useBootstrap();
  const currentGw = bootstrap ? getCurrentGameweek(bootstrap) : null;
  const nextDeadline = bootstrap ? getNextDeadline(bootstrap) : null;
  const countdown = useCountdown(nextDeadline?.deadlineTime ?? null);
  useLiveSnapshot(currentGw);
  const agoMs = useLiveAgoMs();
  const { estimate } = useLiveRankEstimate(entryId);
  // "Live" only while the gameweek is in progress. An event stays current until
  // the next deadline, so going by is_current alone labelled a gameweek that
  // finished days ago as live.
  const phase = bootstrap ? getGameweekPhase(bootstrap) : null;
  const liveLabel = buildLiveLabel(isMounted ? currentGw : null, phase);

  // Everything below comes from browser-only state: the bootstrap is restored
  // from localStorage and the saved team from storage too, so both exist on the
  // client's first render and never on the server's. Rendering them before
  // mount made the two disagree and React threw away the server HTML.
  const deadlineProps = buildDeadlineProps({ isMounted, nextDeadline, countdown });
  const pillState = buildPillState({ isMounted, entryId, agoMs, estimate });

  return (
    <LiveStatusPill
      liveLabel={liveLabel}
      agoMs={pillState.agoMs}
      rank={pillState.rank}
      movement={pillState.movement}
      direction={pillState.direction}
      teamId={pillState.teamId}
      onDeselect={handleDeselectTeam}
      {...deadlineProps}
      href="/"
    />
  );
}

export function NavBar() {
  const { session, signOut } = useAuth();
  const entryId = useSavedEntryId();
  const links = useNavLinks(entryId, Boolean(session));

  const authProps =
    IS_AUTH_ENABLED && session
      ? {
          onSignOut: () => {
            void signOut();
          },
        }
      : {};

  return (
    <Nav
      links={links}
      statusPill={<NavStatusPill entryId={entryId} />}
      signInHref="/login"
      showAuthButton={IS_AUTH_ENABLED}
      {...authProps}
    />
  );
}
