import type {
  FplBootstrapStatic,
  FplEntry,
  FplEntryGameweekPicks,
  FplFixture,
  FplLiveGameweek,
} from '@simplyfpl/types';

export interface ReplayHistoryRow {
  event: number;
  points: number;
  total_points: number;
  overall_rank: number;
  points_on_bench?: number;
  event_transfers?: number;
  event_transfers_cost?: number;
}

export interface ReplayGameweekFile {
  gw: number;
  picks: FplEntryGameweekPicks;
  live: FplLiveGameweek;
  fixtures: FplFixture[];
  history: ReplayHistoryRow | null;
}

/**
 * The synthetic field's season totals after a gameweek: normal around `mean`
 * with spread `sd`, in points. The bundle builder ranks the demo manager
 * against it, and the replay rebuilds it to estimate the live rank.
 */
export interface ReplayField {
  mean: number;
  sd: number;
}

export interface ReplayManifestRankRow {
  overall_rank: number;
  total_points: number;
  points: number;
  field?: ReplayField;
}

export interface ReplayManifest {
  season: string;
  leagueId: number;
  entryId: number;
  entry: FplEntry;
  gameweeks: number[];
  /** Entries in the synthetic field. Older bundles leave it out. */
  rankedCount?: number;
  ranksByGw: Record<string, ReplayManifestRankRow>;
  generatedAt: string;
}

export interface ReplayBundle {
  manifest: ReplayManifest;
  bootstrap: FplBootstrapStatic;
  byGw: Map<number, ReplayGameweekFile>;
}

export type ReplaySpeed = 1 | 4 | 16 | 60;

export const REPLAY_SPEEDS: readonly ReplaySpeed[] = [1, 4, 16, 60] as const;

export const DEFAULT_GW_DURATION_MS = 60_000;
