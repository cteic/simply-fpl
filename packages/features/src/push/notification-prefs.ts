import type { LeagueAlertRule } from '@simplyfpl/types';

export interface NotificationPrefs {
  deadlineReminder: boolean;
  captainScored: boolean;
  bonusConfirmed: boolean;
  goalScored: boolean;
  assist: boolean;
  redCard: boolean;
  rankSwing: boolean;
  rankSwingThreshold: number;
  quietHoursStart: number | null;
  quietHoursEnd: number | null;
}

export const DEFAULT_PREFS: NotificationPrefs = {
  deadlineReminder: true,
  captainScored: true,
  bonusConfirmed: false,
  goalScored: true,
  assist: true,
  redCard: true,
  rankSwing: false,
  rankSwingThreshold: 5000,
  quietHoursStart: null,
  quietHoursEnd: null,
};

function booleanOr(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function numberOr<T>(value: unknown, fallback: T): number | T {
  return typeof value === 'number' ? value : fallback;
}

export function parsePrefsResponse(data: Record<string, unknown>): NotificationPrefs {
  return {
    deadlineReminder: booleanOr(data['deadline_reminder'], true),
    captainScored: booleanOr(data['captain_scored'], true),
    bonusConfirmed: booleanOr(data['bonus_confirmed'], false),
    goalScored: booleanOr(data['goal_scored'], true),
    assist: booleanOr(data['assist'], true),
    redCard: booleanOr(data['red_card'], true),
    rankSwing: booleanOr(data['rank_swing'], false),
    rankSwingThreshold: numberOr(data['rank_swing_threshold'], 5000),
    quietHoursStart: numberOr(data['quiet_hours_start'], null),
    quietHoursEnd: numberOr(data['quiet_hours_end'], null),
  };
}

function nullableNumber(value: unknown): number | null {
  return typeof value === 'number' ? value : null;
}

/**
 * Builds alert rules from the league-alerts response. A row the API did not
 * send as an object with a numeric league_id is skipped, so one malformed row
 * no longer throws inside the map and discards every valid rule with it.
 */
export function parseLeagueAlertRows(data: unknown): LeagueAlertRule[] {
  if (!Array.isArray(data)) return [];
  const rules: LeagueAlertRule[] = [];
  for (const row of data) {
    if (!row || typeof row !== 'object') continue;
    const record: Record<string, unknown> = row;
    if (typeof record['league_id'] !== 'number') continue;
    rules.push({
      leagueId: record['league_id'],
      topN: nullableNumber(record['top_n']),
      swingN: nullableNumber(record['swing_n']),
    });
  }
  return rules;
}

type BooleanPrefKey =
  | 'deadlineReminder'
  | 'captainScored'
  | 'bonusConfirmed'
  | 'goalScored'
  | 'assist'
  | 'redCard'
  | 'rankSwing';

const BOOLEAN_PREF_API_KEYS: [BooleanPrefKey, string][] = [
  ['deadlineReminder', 'deadline_reminder'],
  ['captainScored', 'captain_scored'],
  ['bonusConfirmed', 'bonus_confirmed'],
  ['goalScored', 'goal_scored'],
  ['assist', 'assist'],
  ['redCard', 'red_card'],
  ['rankSwing', 'rank_swing'],
];

export function prefsToApiBody(updates: Partial<NotificationPrefs>): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  for (const [key, apiKey] of BOOLEAN_PREF_API_KEYS) {
    const isEnabled = updates[key];
    if (typeof isEnabled === 'boolean') body[apiKey] = isEnabled;
  }
  if (typeof updates.rankSwingThreshold === 'number')
    body['rank_swing_threshold'] = updates.rankSwingThreshold;
  if ('quietHoursStart' in updates) body['quiet_hours_start'] = updates.quietHoursStart ?? null;
  if ('quietHoursEnd' in updates) body['quiet_hours_end'] = updates.quietHoursEnd ?? null;
  return body;
}
