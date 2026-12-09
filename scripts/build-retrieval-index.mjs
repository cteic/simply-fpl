#!/usr/bin/env node
/**
 * Build the committed season retrieval index.
 *
 * Source data, all already in the repo:
 *   apps/web/public/replay/<season>/bootstrap.json  players, teams, events
 *   apps/web/public/replay/<season>/gw<N>.json      per-gameweek live stats + fixtures
 *   var/cohorts/gw<N>/score-distribution.json       per-cohort score distributions
 *
 * Re-runnable: it reads whatever gameweek files exist and overwrites the
 * artifact, so adding gw39.json and re-running is the whole update path. The
 * output is deterministic for a given input, so a no-change re-run leaves the
 * file byte-identical.
 *
 * Field extraction only. Chunk text, query parsing and ranking all live in
 * packages/fpl-client/src/retrieval and are unit-tested there.
 * `season-index.spec.ts` asserts this file's invariants.
 *
 * Usage:
 *   node scripts/build-retrieval-index.mjs
 *   node scripts/build-retrieval-index.mjs --season=2025-26 --check
 */
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_SEASON = '2025-26';
const OUT_FILE = join(REPO_ROOT, 'packages/fpl-client/src/retrieval/season-index.generated.ts');
// 'legendary' is deliberately absent. var/cohorts/README.md records it as "a
// duplicate of the top 1000; ignore for calibration", and the captured numbers
// are byte-identical to top_1k. Indexing it would answer a question about the
// top 100 with the top 1000's mean.
const COHORT_KEYS = ['overall', 'top_100k', 'top_10k', 'top_1k'];

function log(message) {
  process.stdout.write(`[${new Date().toISOString()}] ${message}\n`);
}

function parseArgs(argv) {
  const out = { season: DEFAULT_SEASON, check: false };
  for (const arg of argv) {
    if (arg === '--check') {
      out.check = true;
      continue;
    }
    const match = arg.match(/^--([^=]+)=(.+)$/);
    if (match) out[match[1]] = match[2];
  }
  return out;
}

async function readJson(path) {
  return JSON.parse(await readFile(path, 'utf8'));
}

async function listGameweekFiles(replayDir) {
  const entries = await readdir(replayDir);
  const gws = [];
  for (const name of entries) {
    const match = name.match(/^gw(\d+)\.json$/);
    if (match) gws.push(Number(match[1]));
  }
  return gws.sort((a, b) => a - b);
}

/** Keep only the ownership figure's numeric value; the API sends it as a string. */
function toNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function buildPlayers(bootstrap) {
  return bootstrap.elements.map((element) => ({
    id: element.id,
    webName: element.web_name,
    fullName: `${element.first_name ?? ''} ${element.second_name ?? ''}`.trim(),
    teamId: element.team,
    positionId: element.element_type,
    costTenths: element.now_cost,
    ownershipPercent: toNumber(element.selected_by_percent),
    seasonPoints: element.total_points ?? 0,
  }));
}

function buildTeams(bootstrap) {
  return bootstrap.teams.map((team) => ({
    id: team.id,
    name: team.name,
    shortName: team.short_name,
  }));
}

function buildEvents(bootstrap) {
  return bootstrap.events.map((event) => ({
    gameweek: event.id,
    deadlineTime: event.deadline_time,
    averageScore: event.average_entry_score ?? 0,
    highestScore: event.highest_score ?? 0,
  }));
}

function buildPositions(bootstrap) {
  const positions = {};
  for (const type of bootstrap.element_types) {
    positions[String(type.id)] = type.singular_name;
  }
  return positions;
}

/**
 * One tuple per player-gameweek that actually happened.
 *
 * Empty rows are dropped: most of the 29,747 rows are a player who did not
 * feature, and "0 points from 0 minutes" is not a fact worth retrieving. A
 * zero-minute row is only empty if it records nothing at all. An unused
 * substitute can still be booked: player 218 in gameweek 22 has no minutes, a
 * yellow card and minus one point, which is a real fact about that gameweek.
 *
 * Column order must match PerformanceTuple in types.ts.
 */
/** True when the row records nothing: no minutes, no points, no cards, no events. */
function isEmptyStatLine(s) {
  const fields = [
    'minutes',
    'total_points',
    'goals_scored',
    'assists',
    'clean_sheets',
    'goals_conceded',
    'saves',
    'bonus',
    'bps',
    'yellow_cards',
    'red_cards',
  ];
  return fields.every((field) => (s[field] ?? 0) === 0);
}

function buildPerformances(gameweekPayloads) {
  const rows = [];
  for (const { gw, payload } of gameweekPayloads) {
    for (const element of payload.live?.elements ?? []) {
      const s = element.stats ?? {};
      if (isEmptyStatLine(s)) continue;
      rows.push([
        element.id,
        gw,
        s.minutes ?? 0,
        s.total_points ?? 0,
        s.goals_scored ?? 0,
        s.assists ?? 0,
        s.clean_sheets ?? 0,
        s.goals_conceded ?? 0,
        s.saves ?? 0,
        s.bonus ?? 0,
        s.bps ?? 0,
        s.yellow_cards ?? 0,
        s.red_cards ?? 0,
      ]);
    }
  }
  rows.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  return rows;
}

function buildFixtures(gameweekPayloads) {
  const seen = new Set();
  const fixtures = [];
  for (const { gw, payload } of gameweekPayloads) {
    for (const fixture of payload.fixtures ?? []) {
      if (seen.has(fixture.id)) continue;
      seen.add(fixture.id);
      fixtures.push({
        id: fixture.id,
        gameweek: fixture.event ?? gw,
        homeTeamId: fixture.team_h,
        awayTeamId: fixture.team_a,
        homeScore: fixture.team_h_score ?? null,
        awayScore: fixture.team_a_score ?? null,
        kickoffTime: fixture.kickoff_time ?? '',
      });
    }
  }
  fixtures.sort((a, b) => a.gameweek - b.gameweek || a.id - b.id);
  return fixtures;
}

async function buildCohortScores(cohortsDir) {
  let entries;
  try {
    entries = await readdir(cohortsDir, { withFileTypes: true });
  } catch {
    log('no var/cohorts directory, so cohort chunks will be empty');
    return [];
  }
  const gws = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const match = entry.name.match(/^gw(\d+)$/);
    if (match) gws.push(Number(match[1]));
  }
  gws.sort((a, b) => a - b);

  const scores = [];
  for (const gw of gws) {
    let distribution;
    try {
      distribution = await readJson(join(cohortsDir, `gw${gw}`, 'score-distribution.json'));
    } catch {
      continue;
    }
    for (const cohort of COHORT_KEYS) {
      const row = distribution.cohorts?.[cohort];
      if (!row) continue;
      scores.push({
        gameweek: gw,
        cohort,
        sampleSize: row.sampleSize ?? 0,
        mean: row.mean ?? 0,
        median: row.median ?? 0,
        min: row.min ?? 0,
        max: row.max ?? 0,
        p10: row.percentiles?.p10 ?? 0,
        p90: row.percentiles?.p90 ?? 0,
      });
    }
  }
  return scores;
}

/**
 * Render the artifact as a TypeScript module.
 *
 * Performance tuples are written one row per line rather than left to
 * JSON.stringify's indenting, which would put each of the 13 numbers on its own
 * line and turn a 400 KB file into 1.8 MB. Prettier leaves both alone, so the
 * compact form is what gets committed.
 */
function renderArtifact(index) {
  const { performances, ...rest } = index;
  const head = JSON.stringify(rest, null, 2).replace(/\n\}$/, '');
  // No trailing comma on the last row, so the artifact's body is also valid JSON.
  const rows = performances.map((row) => `    [${row.join(', ')}]`).join(',\n');
  return `// AUTO-GENERATED by scripts/build-retrieval-index.mjs. Do not edit by hand.
// Sources: apps/web/public/replay/${index.season}/{bootstrap,gw*}.json, var/cohorts/gw*/score-distribution.json
// Re-run: pnpm build:retrieval-index
//
// Columns of each performance row match PerformanceTuple in ./types:
// playerId, gameweek, minutes, points, goals, assists, cleanSheets,
// goalsConceded, saves, bonus, bps, yellowCards, redCards
import type { SeasonRetrievalIndex } from './types';

export const SEASON_RETRIEVAL_INDEX: SeasonRetrievalIndex = ${head},
  "performances": [
${rows}
  ]
};
`;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const season = args.season;
  const replayDir = join(REPO_ROOT, 'apps/web/public/replay', season);
  const cohortsDir = join(REPO_ROOT, 'var/cohorts');

  log(`reading bootstrap for ${season}`);
  const bootstrap = await readJson(join(replayDir, 'bootstrap.json'));

  const gws = await listGameweekFiles(replayDir);
  log(`found ${gws.length} gameweek files`);
  const gameweekPayloads = [];
  for (const gw of gws) {
    gameweekPayloads.push({ gw, payload: await readJson(join(replayDir, `gw${gw}.json`)) });
  }

  const performances = buildPerformances(gameweekPayloads);
  const fixtures = buildFixtures(gameweekPayloads);
  const cohortScores = await buildCohortScores(cohortsDir);

  const index = {
    season,
    // Pinned to the newest gameweek's deadline rather than the clock, so a
    // re-run with unchanged inputs produces an unchanged file.
    builtAt: bootstrap.events?.[gws.length - 1]?.deadline_time ?? '',
    gameweeks: gws,
    positions: buildPositions(bootstrap),
    teams: buildTeams(bootstrap),
    players: buildPlayers(bootstrap),
    events: buildEvents(bootstrap),
    fixtures,
    performances,
    cohortScores,
  };

  const rendered = renderArtifact(index);

  if (args.check) {
    const existing = await readFile(OUT_FILE, 'utf8').catch(() => '');
    if (existing === rendered) {
      log('index is up to date');
      return;
    }
    log('ERROR: committed index does not match the source data. Run pnpm build:retrieval-index');
    process.exitCode = 1;
    return;
  }

  await writeFile(OUT_FILE, rendered, 'utf8');
  log(
    `wrote ${performances.length} performances, ${index.players.length} players, ` +
      `${fixtures.length} fixtures, ${cohortScores.length} cohort rows`
  );
  log(`-> ${OUT_FILE}`);
}

await main();
