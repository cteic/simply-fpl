import type { CohortAggregates } from '@simplyfpl/features/cohorts';
import type { CohortTableRow, StatTileTone } from '@simplyfpl/ui';

export interface Tile {
  label: string;
  value: string;
  tick: number | null;
  sub: string;
  tone: StatTileTone;
}

export interface TileInputs {
  isReady: boolean;
  displayedPoints: number;
  gwSub: string;
  totalPoints: number | undefined;
  benchPoints: number;
  overallAvg: number | null | undefined;
  top10kAvg: number | null | undefined;
  livePoints: number;
  captainName: string;
  captainSub: string;
  defconPoints: number;
}

function leadingTiles(inputs: TileInputs): Tile[] {
  const { isReady, displayedPoints, gwSub, totalPoints, benchPoints } = inputs;
  return [
    {
      label: 'GW pts',
      value: String(isReady ? displayedPoints : '—'),
      tick: isReady ? displayedPoints : null,
      sub: gwSub,
      tone: 'positive',
    },
    {
      label: 'Total',
      value: totalPoints ? totalPoints.toLocaleString() : '—',
      tick: totalPoints ?? null,
      sub: 'overall',
      tone: 'brand',
    },
    {
      label: 'Bench',
      value: String(isReady ? benchPoints : '—'),
      tick: isReady ? benchPoints : null,
      sub: 'on bench',
      tone: 'neutral',
    },
  ];
}

function benchmarkTiles(inputs: TileInputs): Tile[] {
  const { isReady, overallAvg, top10kAvg, livePoints } = inputs;
  const isShowingSafety = overallAvg != null;
  const isShowingOffTop10k = isReady && top10kAvg != null;
  const safetyValue = overallAvg != null ? String(Math.round(overallAvg)) : '—';
  const offTop10kValue =
    isReady && top10kAvg != null ? String(Math.max(0, Math.round(top10kAvg) - livePoints)) : '—';
  return [
    ...(isShowingSafety
      ? [
          {
            label: 'Safety',
            value: safetyValue,
            tick: null,
            sub: 'green arrow',
            tone: 'positive' as const,
          },
        ]
      : []),
    ...(isShowingOffTop10k
      ? [
          {
            label: 'Off 10k',
            value: offTop10kValue,
            tick: null,
            sub: 'pts behind',
            tone: 'warning' as const,
          },
        ]
      : []),
  ];
}

export function buildTiles(inputs: TileInputs): Tile[] {
  const { isReady, captainName, captainSub, defconPoints } = inputs;
  return [
    ...leadingTiles(inputs),
    ...benchmarkTiles(inputs),
    { label: 'Captain', value: captainName, tick: null, sub: captainSub, tone: 'negative' },
    ...(isReady && defconPoints > 0
      ? [
          {
            label: 'DefCon',
            value: String(defconPoints),
            tick: defconPoints,
            sub: 'def pts',
            tone: 'positive' as const,
          },
        ]
      : []),
  ];
}

export interface GwSubInputs {
  isGwFinished: boolean;
  isReady: boolean;
  hasAutosubs: boolean;
  isShowingPostSubs: boolean;
  livePoints: number;
  postSubsPoints: number;
}

export function gwSubLabel(inputs: GwSubInputs): string {
  const { isGwFinished, isReady, hasAutosubs, isShowingPostSubs, livePoints, postSubsPoints } =
    inputs;
  // A settled gameweek's score is final, not live.
  let gwSub = isGwFinished ? 'final' : 'live';
  if (isReady && hasAutosubs) {
    gwSub = isShowingPostSubs ? `Pre-subs ${livePoints}` : `Post-subs ${postSubsPoints}`;
  }
  return gwSub;
}

function roundedOrDash(value: number | null | undefined): number | string {
  return value != null ? Math.round(value) : '—';
}

export interface CohortInputs {
  aggregates: CohortAggregates | undefined;
  isReady: boolean;
  livePoints: number;
  playersPlayed: number | null;
  captainPointsValue: number | null;
}

export function buildCohortRows(inputs: CohortInputs): CohortTableRow[] {
  const { aggregates, isReady, livePoints } = inputs;
  if (!(aggregates && isReady)) return [];
  return [
    {
      label: 'Score',
      you: livePoints,
      top10k: roundedOrDash(aggregates.tiers.top_10k?.avg_event_points),
      overall: roundedOrDash(aggregates.tiers.overall?.avg_event_points),
      legendary: roundedOrDash(aggregates.tiers.legendary?.avg_event_points),
    },
    {
      label: 'Players played',
      you: inputs.playersPlayed ?? '—',
      top10k: '—',
      overall: '—',
      legendary: '—',
    },
    { label: 'Budget played', you: '—', top10k: '—', overall: '—', legendary: '—' },
    {
      label: 'Captain pts',
      you: inputs.captainPointsValue ?? '—',
      top10k: '—',
      overall: '—',
      legendary: '—',
    },
  ];
}
