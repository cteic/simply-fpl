import type { FplEntryPick } from './fpl';

// Computed/app types
export interface LiveRankEntry {
  entryId: number;
  entryName: string;
  playerName: string;
  livePoints: number;
  liveRank: number | null;
  previousRank: number;
  rankMovement: number;
  picks: FplEntryPick[];
}

export type ThemeName = 'touchline' | 'stadium' | 'bold' | 'quiet';

/** `pre`: before the deadline. `live`: in progress. `settled`: finished. */
export type GameweekPhase = 'pre' | 'live' | 'settled';

/** A manager's standing in one mini-league. */
export interface LeaguePosition {
  rank: number;
  /** League size. Null when only part of the standings was read. */
  managers: number | null;
  /** Places gained since last gameweek. Negative when they dropped. */
  movement: number;
  /** The manager directly above, and the points needed to draw level. */
  above: { name: string; gap: number } | null;
  /** The manager directly below, and the cushion over them. */
  below: { name: string; gap: number } | null;
  /** Points behind first place. Zero when leading. */
  gapToLeader: number;
  /**
   * Place within the league on this gameweek's score alone. Null when only
   * part of the standings was read, since unseen managers may have scored more.
   */
  gameweekPlace: number | null;
}

export type LiveSquadEventKind = 'goal' | 'assist' | 'bonus' | 'red_card' | 'clean_sheet_lost';

/** Something that just happened to one of the manager's players. */
export interface LiveSquadEvent {
  /** Stable across re-renders, unique per occurrence. */
  id: string;
  kind: LiveSquadEventKind;
  elementId: number;
  playerName: string;
  isCaptain: boolean;
  onBench: boolean;
  /** Change to the manager's score from this player in this refresh. */
  pointsDelta: number;
}

/** A squad event kept for the rest of the gameweek, with the time it was seen. */
export interface LiveLogEntry {
  event: LiveSquadEvent;
  /** When this device detected the event, in epoch milliseconds. */
  detectedAt: number;
}

export type SeasonArrow = 'green' | 'red' | 'flat';

export interface SeasonStoryPoint {
  gw: number;
  /** Overall rank after this gameweek. */
  rank: number;
  /** Points scored in this gameweek. */
  points: number;
  arrow: SeasonArrow;
}

/** A manager's season so far, built from settled gameweek history. */
export interface SeasonStory {
  trajectory: SeasonStoryPoint[];
  bestRank: { gw: number; rank: number } | null;
  bestGameweek: { gw: number; points: number; gwRank: number } | null;
  greenArrows: number;
  redArrows: number;
  /** The current run of same-coloured arrows, counted back from the latest gameweek. */
  streak: { direction: 'green' | 'red' | 'none'; length: number };
  /** Points left on the bench across the season. */
  benchPoints: number;
  /** Points spent on transfer hits across the season. */
  hitPoints: number;
}

export interface ComparisonSiteEntry {
  slug: string;
  label: string;
  url: string;
  timeToFirstData: number | null;
  totalBytes: number;
  thirdPartyCount: number;
  screenshotKey: string;
}

export interface ComparisonSnapshot {
  measuredAt: string;
  week: string;
  sites: ComparisonSiteEntry[];
}

// Detailed league / rivals table row (presentational contract for #113)
export interface DetailedLeagueCaptain {
  name: string;
  points: number;
  multiplier: number; // 2 = (C), 3 = (TC)
}

export interface DetailedLeagueRowData {
  position: number;
  managerName: string;
  teamName: string;
  entryId: number;
  overallRank: number | null;
  gwPoints: number; // gross GW points, before any transfer hit
  transferHits: number; // points cost of hits this GW (positive, e.g. 4)
  totalPoints: number;
  captain: DetailedLeagueCaptain | null;
  benchPointsWasted: number;
  activeChip: string | null;
  transfersOut: string[];
  transfersIn: string[];
  playersPlayed: number;
  playersTotal: number;
  rankMovement?: number; // positive = climbed, negative = dropped
  isYou?: boolean;
}
