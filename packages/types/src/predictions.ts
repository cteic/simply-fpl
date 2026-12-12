// Match-day predictions (RFC 011): a points-only game inside a mini-league.
// One round per league per gameweek, built and settled by code.

export type PredictionTemplate =
  | 'captain_over_under'
  | 'league_top_scorer'
  | 'head_to_head'
  | 'differential'
  | 'clean_sheet';

export type PredictionOverUnderOption = 'over' | 'under';
export type PredictionYesNoOption = 'yes' | 'no';

export interface PredictionPlayerRef {
  element: number;
  webName: string;
  teamId: number;
  /** 1=GKP, 2=DEF, 3=MID, 4=FWD. Decides what counts as a return. */
  elementType: number;
}

export interface PredictionManagerRef {
  entry: number;
  playerName: string;
  entryName: string;
}

interface PredictionQuestionBase {
  /** Stable across rebuilds: `<leagueId>:<gw>:<template>`. */
  id: string;
  /** Every answer a player may give. Manager options are the entry id as a string. */
  optionIds: string[];
}

/** "Haaland (most-captained in this league): over or under 7.5 points?" */
export interface CaptainOverUnderQuestion extends PredictionQuestionBase {
  template: 'captain_over_under';
  player: PredictionPlayerRef;
  /** Always a half point, so the player's score is never level with it. */
  line: number;
  captainedBy: number;
  leagueSize: number;
  /** The player's fixtures this gameweek. Any one postponed voids the question. */
  fixtureIds: number[];
}

/** "Who scores most this week: Dave, Sam, Aoife or Niamh?" */
export interface LeagueTopScorerQuestion extends PredictionQuestionBase {
  template: 'league_top_scorer';
  managers: PredictionManagerRef[];
}

/** "Dave or Sam this week?" */
export interface HeadToHeadQuestion extends PredictionQuestionBase {
  template: 'head_to_head';
  managers: [PredictionManagerRef, PredictionManagerRef];
}

/** "Will Mbeumo (owned by 1 of 12 here) return?" */
export interface DifferentialQuestion extends PredictionQuestionBase {
  template: 'differential';
  player: PredictionPlayerRef;
  ownedBy: number;
  leagueSize: number;
  fixtureIds: number[];
}

/** "Arsenal clean sheet: yes or no?" */
export interface CleanSheetQuestion extends PredictionQuestionBase {
  template: 'clean_sheet';
  teamId: number;
  teamName: string;
  opponentTeamId: number;
  isHome: boolean;
  fixtureId: number;
  /** Goalkeeper and defender picks from this team across the league. */
  ownedDefenders: number;
}

export type PredictionQuestion =
  | CaptainOverUnderQuestion
  | LeagueTopScorerQuestion
  | HeadToHeadQuestion
  | DifferentialQuestion
  | CleanSheetQuestion;

export interface PredictionRound {
  leagueId: number;
  gw: number;
  /** The gameweek's FPL deadline (ISO). Answers lock here. Null when the bootstrap has no such event. */
  locksAt: string | null;
  /** In template order. A template the league's data cannot fill is left out. */
  questions: PredictionQuestion[];
}

export type PredictionVoidReason = 'fixture_postponed' | 'missing_data';

interface PredictionOutcomeBase {
  questionId: string;
  template: PredictionTemplate;
}

export interface PredictionSettledOutcome extends PredictionOutcomeBase {
  status: 'settled';
  /** Usually one option. Managers level on points are all correct. */
  correctOptionIds: string[];
}

export interface PredictionVoidOutcome extends PredictionOutcomeBase {
  status: 'void';
  reason: PredictionVoidReason;
}

/** A fixture the question depends on is not final yet, so bonus points may still move. */
export interface PredictionPendingOutcome extends PredictionOutcomeBase {
  status: 'pending';
}

export type PredictionOutcome =
  | PredictionSettledOutcome
  | PredictionVoidOutcome
  | PredictionPendingOutcome;

export interface PredictionSettlement {
  leagueId: number;
  gw: number;
  /** True once no outcome is pending. Scores are final only then. */
  complete: boolean;
  /** One per question, in the round's order. */
  outcomes: PredictionOutcome[];
}

/** One player's answers: question id to chosen option id. */
export type PredictionAnswers = Record<string, string>;
