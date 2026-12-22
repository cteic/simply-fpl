import { liveBattle } from '@simplyfpl/features';
import {
  calculateLivePoints,
  computeDefConProgress,
  predictBonusPoints,
  projectPostSubsPicks,
} from '@simplyfpl/fpl-client';
import type { BonusPrediction, LiveRankEstimate } from '@simplyfpl/fpl-client';
import type {
  FplBootstrapStatic,
  FplEntry,
  FplEntryGameweekPicks,
  FplFixture,
  FplLiveGameweek,
} from '@simplyfpl/types';

const { computeLiveBattle } = liveBattle;

type Pick = FplEntryGameweekPicks['picks'][number];

export interface ReadyInputs {
  entry: FplEntry;
  picks: FplEntryGameweekPicks;
  liveGw: FplLiveGameweek;
  bootstrap: FplBootstrapStatic;
}

export function toReadyInputs(inputs: {
  entry: FplEntry | undefined;
  picks: FplEntryGameweekPicks | null | undefined;
  liveGw: FplLiveGameweek | undefined;
  bootstrap: FplBootstrapStatic | undefined;
}): ReadyInputs | null {
  const { entry, picks, liveGw, bootstrap } = inputs;
  if (!entry || !picks || !liveGw || !bootstrap) return null;
  return { entry, picks, liveGw, bootstrap };
}

export function computePoints(ready: ReadyInputs | null, fixtures: FplFixture[] | undefined) {
  if (ready === null) {
    return {
      bonusMap: new Map<number, BonusPrediction>(),
      battle: null,
      livePoints: 0,
      postSubsPoints: 0,
      projectedPicks: null,
    };
  }
  const { picks, liveGw, bootstrap } = ready;
  const bonusMap = fixtures
    ? predictBonusPoints(liveGw, fixtures, bootstrap)
    : new Map<number, BonusPrediction>();
  const battle = fixtures
    ? computeLiveBattle({ yourPicks: picks, bootstrap, liveGw, fixtures, bonusMap })
    : null;
  const livePoints = calculateLivePoints(picks, liveGw, bonusMap);
  // Same projection as the rank estimate, so the tile and the rank describe
  // the same picks. Without fixtures nobody can be ruled out yet.
  const projectedPicks = fixtures
    ? projectPostSubsPicks({ picks, liveGw, bootstrap, fixtures })
    : null;
  const postSubsPoints = projectedPicks
    ? calculateLivePoints(projectedPicks, liveGw, bonusMap)
    : livePoints;
  return { bonusMap, battle, livePoints, postSubsPoints, projectedPicks };
}

export function provisionalBonusTotal(
  ready: ReadyInputs | null,
  bonusMap: Map<number, BonusPrediction>
): number {
  if (ready === null) return 0;
  return ready.picks.picks
    .filter((p) => p.position <= 11)
    .reduce((sum, p) => {
      const info = bonusMap.get(p.element);
      const bonus = info?.provisional ? info.bonus : 0;
      return sum + bonus * p.multiplier;
    }, 0);
}

export function defconGwPoints(ready: ReadyInputs | null): number {
  if (ready === null) return 0;
  const { picks, bootstrap, liveGw } = ready;
  return picks.picks
    .filter((p) => p.position <= 11)
    .reduce((sum, p) => {
      const player = bootstrap.elements.find((e) => e.id === p.element);
      const live = liveGw.elements.find((e) => e.id === p.element);
      if (!player || !live) return sum;
      const progress = computeDefConProgress(player.element_type, {
        clearances_blocks_interceptions: live.stats.clearances_blocks_interceptions,
        tackles: live.stats.tackles,
      });
      return sum + (progress.awarded ? 2 : 0);
    }, 0);
}

interface CaptainSummary {
  captainName: string;
  captainSub: string;
  captainPointsValue: number | null;
}

function captainDetails(ready: ReadyInputs, captainPick: Pick): CaptainSummary {
  const captainPlayer = ready.bootstrap.elements.find((e) => e.id === captainPick.element);
  const captainLive = ready.liveGw.elements.find((e) => e.id === captainPick.element);
  const isCaptainTbp = (captainLive?.stats.minutes ?? 0) === 0;
  const captainPts = (captainLive?.stats.total_points ?? 0) * captainPick.multiplier;
  return {
    captainName: captainPlayer?.web_name ?? '—',
    captainSub: `×${captainPick.multiplier} · ${isCaptainTbp ? 'TBP' : `${captainPts} pts`}`,
    captainPointsValue: isCaptainTbp ? null : captainPts,
  };
}

export function captainSummary(ready: ReadyInputs | null): CaptainSummary {
  const captainPick = ready?.picks.picks.find((p) => p.is_captain);
  if (ready && captainPick) return captainDetails(ready, captainPick);
  return { captainName: '—', captainSub: 'no captain set', captainPointsValue: null };
}

export function playersPlayed(ready: ReadyInputs | null): number | null {
  if (ready === null) return null;
  const liveById = new Map(ready.liveGw.elements.map((e) => [e.id, e]));
  return ready.picks.picks.filter(
    (p) => p.position <= 11 && (liveById.get(p.element)?.stats.minutes ?? 0) > 0
  ).length;
}

export type HeroStatus = 'final' | 'moved' | 'live';

export interface HeroInputs {
  estimate: LiveRankEstimate | null;
  postSubsEstimate: LiveRankEstimate | null;
  activeEstimate: LiveRankEstimate | null;
  isGwFinished: boolean;
  settledRank: number | null;
  hasAutosubs: boolean;
  isShowingPostSubs: boolean;
}

function subsAltLabel(inputs: HeroInputs): string | null {
  const { estimate, postSubsEstimate, hasAutosubs, isShowingPostSubs } = inputs;
  // The other side of the pre/post toggle, from the same model as the hero.
  let label: string | null = null;
  if (estimate && postSubsEstimate && hasAutosubs) {
    label = isShowingPostSubs
      ? `Pre-subs ~${estimate.liveRank.toLocaleString()}`
      : `Post-subs ~${postSubsEstimate.liveRank.toLocaleString()}`;
  }
  return label;
}

function movementLabel(activeEstimate: LiveRankEstimate | null): string | null {
  return activeEstimate && activeEstimate.movement !== 0
    ? `${activeEstimate.direction === 'up' ? '↑' : '↓'} ${Math.abs(activeEstimate.movement).toLocaleString()}`
    : null;
}

export function describeHero(inputs: HeroInputs) {
  const { estimate, activeEstimate, isGwFinished, settledRank } = inputs;
  const heroRank = activeEstimate?.liveRank ?? (isGwFinished ? settledRank : null);
  const heroLabel = estimate === null && isGwFinished ? 'overall rank' : 'est. live rank';
  const movement = movementLabel(activeEstimate);

  // What the line under the rank says. A settled gameweek has no estimate, so
  // it must not claim to be live or show movement "since GW start".
  let heroStatus: HeroStatus = 'live';
  if (isGwFinished && estimate === null) heroStatus = 'final';
  else if (movement) heroStatus = 'moved';

  return {
    heroRank,
    heroLabel,
    movementLabel: movement,
    heroStatus,
    subsAltLabel: subsAltLabel(inputs),
  };
}
