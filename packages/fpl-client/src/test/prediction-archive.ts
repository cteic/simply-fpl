import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

import type {
  FplBootstrapStatic,
  FplEntryGameweekPicks,
  FplFixture,
  FplLeague,
  FplLeagueStanding,
  FplLiveGameweek,
} from '@simplyfpl/types';

const SEASON_ROOT = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  '..',
  '..',
  'var',
  'season-archive',
  '2025-26'
);

export const ARCHIVE_LEAGUE_ID = 99000001;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function isBootstrap(value: unknown): value is FplBootstrapStatic {
  return (
    isRecord(value) &&
    Array.isArray(value.elements) &&
    Array.isArray(value.teams) &&
    Array.isArray(value.events)
  );
}

function isFixtureList(value: unknown): value is FplFixture[] {
  return Array.isArray(value) && value.every((row) => isRecord(row) && typeof row.id === 'number');
}

function isLiveGameweek(value: unknown): value is FplLiveGameweek {
  return isRecord(value) && Array.isArray(value.elements);
}

function isGameweekPicks(value: unknown): value is FplEntryGameweekPicks {
  return isRecord(value) && Array.isArray(value.picks) && isRecord(value.entry_history);
}

function isLeague(value: unknown): value is FplLeague {
  return (
    isRecord(value) &&
    isRecord(value.league) &&
    isRecord(value.standings) &&
    Array.isArray(value.standings.results)
  );
}

function leagueRoot(): string {
  return join(SEASON_ROOT, `league-${ARCHIVE_LEAGUE_ID}`);
}

export function loadArchiveBootstrap(): FplBootstrapStatic {
  const raw = readJson(join(SEASON_ROOT, 'bootstrap-static.json'));
  if (!isBootstrap(raw)) throw new Error('archived bootstrap-static.json has an unexpected shape');
  return raw;
}

export function loadArchiveFixtures(gw: number): FplFixture[] {
  const raw = readJson(join(SEASON_ROOT, `gw${gw}`, 'fixtures.json'));
  if (!isFixtureList(raw)) throw new Error(`archived gw${gw} fixtures have an unexpected shape`);
  return raw;
}

export function loadArchiveLive(gw: number): FplLiveGameweek {
  const gz = readFileSync(join(SEASON_ROOT, `gw${gw}`, 'live.json.gz'));
  const raw: unknown = JSON.parse(gunzipSync(gz).toString('utf8'));
  if (!isLiveGameweek(raw)) throw new Error(`archived gw${gw} live data has an unexpected shape`);
  return raw;
}

/** Every archived manager's picks for one gameweek, keyed by entry id. */
export function loadArchivePicks(gw: number): Record<number, FplEntryGameweekPicks> {
  const entryRoot = join(leagueRoot(), 'entry');
  const picksByEntry: Record<number, FplEntryGameweekPicks> = {};
  for (const dirent of readdirSync(entryRoot, { withFileTypes: true })) {
    if (!dirent.isDirectory()) continue;
    let raw: unknown;
    try {
      raw = readJson(join(entryRoot, dirent.name, 'picks', `gw${gw}.json`));
    } catch {
      continue;
    }
    if (isGameweekPicks(raw)) picksByEntry[Number(dirent.name)] = raw;
  }
  return picksByEntry;
}

function loadArchiveLeaguePages(): FplLeague[] {
  const standingsRoot = join(leagueRoot(), 'standings');
  return readdirSync(standingsRoot)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => {
      const raw = readJson(join(standingsRoot, name));
      if (!isLeague(raw)) throw new Error(`archived standings ${name} has an unexpected shape`);
      return raw;
    });
}

/**
 * The league table as it stood once `gw` had finished.
 *
 * The archive keeps only the end-of-season standings, so the table is rebuilt
 * from each manager's archived picks: `total` is their running total after
 * `gw`, `event_total` is their gameweek points before transfer hits, as the
 * FPL standings report it, and rank
 * follows `total` (entry id breaks ties). Names come from the final standings.
 */
export function loadArchiveLeagueAfter(gw: number): FplLeague {
  const pages = loadArchiveLeaguePages();
  const [first] = pages;
  if (!first) throw new Error('archived league has no standings pages');
  const picksByEntry = loadArchivePicks(gw);

  const rows: FplLeagueStanding[] = [];
  for (const row of pages.flatMap((page) => page.standings.results)) {
    const history = picksByEntry[row.entry]?.entry_history;
    if (!history) continue;
    rows.push({
      id: row.id,
      entry: row.entry,
      entry_name: row.entry_name,
      player_name: row.player_name,
      rank: 0,
      last_rank: 0,
      rank_sort: 0,
      total: history.total_points,
      event_total: history.points,
    });
  }
  rows.sort((a, b) => b.total - a.total || a.entry - b.entry);
  const results = rows.map((row, index) => ({ ...row, rank: index + 1, rank_sort: index + 1 }));

  return { league: first.league, standings: { has_next: false, page: 1, results } };
}
