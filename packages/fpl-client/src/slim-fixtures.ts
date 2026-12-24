import type { FplFixture, FplFixtureStat } from '@simplyfpl/types';

type FixtureStatValue = FplFixtureStat['h'][number];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function toStatValues(list: unknown): FixtureStatValue[] {
  if (!Array.isArray(list)) return [];
  const values: FixtureStatValue[] = [];
  for (const entry of list) {
    if (!isRecord(entry)) continue;
    const { element, value } = entry;
    if (typeof element !== 'number' || typeof value !== 'number') continue;
    if (!Number.isFinite(element) || !Number.isFinite(value)) continue;
    values.push({ value, element });
  }
  return values;
}

function isInPlay(f: FplFixture): boolean {
  return f.started === true && !f.finished && f.finished_provisional !== true;
}

/**
 * The one part of the stats blob the client reads: each player's BPS in a
 * fixture that is in play, which the bonus projection ranks on. A fixture that
 * has not started has none, and a finished one uses the official bonus.
 */
function inPlayBps(f: FplFixture): FplFixtureStat[] | null {
  if (!isInPlay(f)) return null;
  const stats: unknown = f.stats;
  if (!Array.isArray(stats)) return null;
  const bps = stats.find(
    (stat: unknown): stat is Record<string, unknown> => isRecord(stat) && stat.identifier === 'bps'
  );
  if (!bps) return null;
  return [{ identifier: 'bps', a: toStatValues(bps.a), h: toStatValues(bps.h) }];
}

export function buildSlimFixtures(fixtures: FplFixture[]): FplFixture[] {
  return fixtures.map((f) => {
    const slim: FplFixture = {
      id: f.id,
      event: f.event,
      finished: f.finished,
      kickoff_time: f.kickoff_time,
      team_h: f.team_h,
      team_a: f.team_a,
      team_h_score: f.team_h_score,
      team_a_score: f.team_a_score,
      team_h_difficulty: f.team_h_difficulty,
      team_a_difficulty: f.team_a_difficulty,
    };
    if (f.started !== undefined) slim.started = f.started;
    if (f.finished_provisional !== undefined) slim.finished_provisional = f.finished_provisional;
    const bps = inPlayBps(f);
    if (bps) slim.stats = bps;
    return slim;
  });
}
