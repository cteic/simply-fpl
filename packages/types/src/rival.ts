import type {
  FplEntryChipPlay,
  FplEntryGameweekPicks,
  FplEntryHistory,
  FplEntryTransfer,
} from './fpl';

/** Everything fetched about one rival's season so far (RFC 008). */
export interface RivalSeasonData {
  entryId: number;
  history: FplEntryHistory;
  transfers: FplEntryTransfer[];
  /** Picks for each finished gameweek, keyed by gameweek id. */
  picksByEvent: Record<number, FplEntryGameweekPicks>;
}

export interface RivalCaptainCount {
  element: number;
  count: number;
}

export interface RivalProfile {
  entryId: number;
  gameweeksPlayed: number;
  /** Share of gameweeks where the captain was the highest-owned player in their XI. */
  captainLoyalty: number;
  /** Top 3 captains by count, most picked first. */
  favouriteCaptains: RivalCaptainCount[];
  /** Captain in the most recent gameweek with picks, or null with no picks. */
  lastCaptain: number | null;
  /** Share of gameweeks played with a points hit. */
  hitRate: number;
  /** Hit rate over weeks they started below the user. Null with no such week. */
  hitsWhenBehind: number | null;
  /** Mean field ownership (percent) of their XI, averaged over the season. */
  templateScore: number;
  chipsUsed: FplEntryChipPlay[];
  chipsLeft: string[];
  /** Share of gameweeks played with zero transfers. */
  setAndForget: number;
  /** Median hours before the deadline that they make a transfer. Null with none. */
  transferTiming: number | null;
  /** Element ids of starters carrying an injury or doubt flag. */
  flaggedStarters: number[];
  /** An estimate: FPL does not publish another manager's free transfers. */
  freeTransfersEstimate: number;
}

export type CaptainCallReason = 'loyal-most-owned' | 'repeat-last' | 'highest-expected';

export type CaptainCallConfidence = 'likely' | 'hard-to-call';

export interface CaptainCall {
  /** Predicted captain's element id. Null when no squad player is eligible. */
  element: number | null;
  reason: CaptainCallReason | null;
  confidence: CaptainCallConfidence;
}

/** Body of the Worker's `GET /rival-profile/{entryId}`. */
export interface RivalProfileResponse {
  entryId: number;
  /** Gameweek the captain call is for. Null once the season has no next gameweek. */
  gw: number | null;
  profile: RivalProfile;
  captainCall: CaptainCall;
}
