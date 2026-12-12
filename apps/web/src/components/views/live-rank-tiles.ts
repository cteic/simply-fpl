import type { FplEntry } from '@simplyfpl/types';
import type { StatTileTone } from '@simplyfpl/ui';

import type { CohortAggregates } from '@/queries/cohort-aggregates';

import type { CaptainSummary, LiveRankPoints } from './live-rank-derive';
import type { WhatIfType } from './live-rank-types';

export interface LiveRankTile {
  label: string;
  value: string;
  tick: number | null;
  sub: string;
  tone: StatTileTone;
  whatIfButton?: (() => void) | undefined;
}

export interface TilesInput {
  isReady: boolean;
  points: LiveRankPoints;
  entry: FplEntry | undefined;
  aggregates: CohortAggregates | undefined;
  benchPoints: number;
  captain: CaptainSummary;
  defconGwPoints: number;
  onWhatIf: (type: WhatIfType, fromId: number) => void;
}

function gwSubFor({ isReady, points }: TilesInput): string {
  let gwSub = 'live points';
  if (isReady && points.isAutosubsApplied) {
    gwSub = points.shouldShowPostSubs
      ? `Pre-subs ${points.livePoints}`
      : `Post-subs ${points.postSubsPoints}`;
  }
  return gwSub;
}

function leadingTiles(input: TilesInput): LiveRankTile[] {
  const { isReady, points, entry, benchPoints } = input;
  const totalPointsLabel = entry?.summary_overall_points
    ? entry.summary_overall_points.toLocaleString()
    : '—';
  return [
    {
      label: 'GW Points',
      value: String(isReady ? points.displayedPoints : '—'),
      tick: isReady ? points.displayedPoints : null,
      sub: gwSubFor(input),
      tone: 'positive',
    },
    {
      label: 'Total Points',
      value: totalPointsLabel,
      tick: entry?.summary_overall_points ?? null,
      sub: 'overall',
      tone: 'brand',
    },
    {
      label: 'On Bench',
      value: String(isReady ? benchPoints : '—'),
      tick: isReady ? benchPoints : null,
      sub: 'autosubs ready',
      tone: 'neutral',
    },
  ];
}

function safetyTiles({ isReady, points, aggregates }: TilesInput): LiveRankTile[] {
  const top10kAvg = aggregates?.tiers.top_10k?.avg_event_points;
  const overallAvg = aggregates?.tiers.overall?.avg_event_points;
  const tiles: LiveRankTile[] = [];
  if (overallAvg != null) {
    tiles.push({
      label: 'Safety Score',
      value: String(Math.round(overallAvg)),
      tick: null,
      sub: 'green-arrow line',
      tone: 'positive',
    });
  }
  if (isReady && top10kAvg != null) {
    tiles.push({
      label: 'Off Top 10k',
      value: String(Math.max(0, Math.round(top10kAvg) - points.livePoints)),
      tick: null,
      sub: 'points behind',
      tone: 'warning',
    });
  }
  return tiles;
}

function captainTile({ captain, onWhatIf }: TilesInput): LiveRankTile {
  const { captainFromId } = captain;
  return {
    label: 'Captain',
    value: captain.captainName,
    tick: null,
    sub: captain.captainSub,
    tone: 'negative',
    whatIfButton: captainFromId !== null ? () => onWhatIf('captain', captainFromId) : undefined,
  };
}

function defconTiles({ isReady, defconGwPoints }: TilesInput): LiveRankTile[] {
  if (!isReady || defconGwPoints <= 0) return [];
  return [
    {
      label: 'DefCon',
      value: String(defconGwPoints),
      tick: defconGwPoints,
      sub: 'def contribution pts',
      tone: 'positive',
    },
  ];
}

export function buildTiles(input: TilesInput): LiveRankTile[] {
  return [...leadingTiles(input), ...safetyTiles(input), captainTile(input), ...defconTiles(input)];
}
