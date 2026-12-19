#!/usr/bin/env node
// Archive a finished FPL season for offline replay.
//
// Hits the PUBLIC FPL API directly (not the SimplyFPL Worker) with a
// descriptive User-Agent. Idempotent and resumable: every output file is
// skipped if it already exists, so a re-run only fetches what is missing.
// Requests are throttled (300-500ms jitter) with exponential backoff + retry
// on 429/5xx so we stay friendly with FPL's rate limits.
//
// Captures only FINAL gameweeks (finished === true AND data_checked === true).
// Unfinished gameweeks (e.g. the live final GW) are listed as pending in the
// manifest and skipped until a later top-up run.
//
// Output tree (under var/season-archive/<season>/):
//   bootstrap-static.json
//   gw<N>/live.json.gz         (gzipped — large)
//   gw<N>/fixtures.json
//   league-<id>/standings/page-<p>.json
//   league-<id>/entry/<id>/entry.json
//   league-<id>/entry/<id>/history.json
//   league-<id>/entry/<id>/picks/gw<N>.json
//   manifest.json
//
// The repo is public, so nothing real about a manager is written. Every
// league and entry id on disk is synthetic, names become "Team <id>" and
// "Manager <id>", entry.json keeps only a synthetic identity, and
// history.json drops past seasons. The real-to-synthetic map lives in a
// gitignored file (ARCHIVE_ID_MAP, default var/season-archive/.id-map.json)
// so a top-up run finds the same synthetic ids. Without that file a top-up
// cannot match existing entries: keep it on the capturing machine.
//
// Usage:
//   node scripts/archive-season.mjs --league=<real league id>
//   node scripts/archive-season.mjs --season=2026-27 --league=<real league id>
//   node scripts/archive-season.mjs --league=<id> --max-entries=5   (quick smoke test)
//
// Run from a network that can reach fantasy.premierleague.com (e.g. a laptop).
import { access, mkdir, readdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const FPL_BASE = 'https://fantasy.premierleague.com/api';

// FPL does not require a contact address, so the default User-Agent carries the
// repo URL and nothing personal: the repo is MIT-licensed and public, and an
// address hardcoded here would ship with it. Set ARCHIVE_CONTACT to volunteer
// one, which is the only way a real address reaches FPL from this script.
const ARCHIVE_CONTACT = process.env['ARCHIVE_CONTACT'];
const USER_AGENT = ARCHIVE_CONTACT
  ? `SimplyFPL-SeasonArchive/1.0 (+https://github.com/pete-watters/simply-fpl; ${ARCHIVE_CONTACT})`
  : 'SimplyFPL-SeasonArchive/1.0 (+https://github.com/pete-watters/simply-fpl)';

const MIN_GAP_MS = 300;
const MAX_GAP_MS = 500;
const MAX_ATTEMPTS = 6;
const BACKOFF_BASE_MS = 1000;
const BACKOFF_CAP_MS = 60_000;

const args = parseArgs(process.argv.slice(2));
const SEASON = String(args.season ?? '2025-26');
const LEAGUE_ID = Number(args.league);
if (!Number.isInteger(LEAGUE_ID) || LEAGUE_ID <= 0) {
  process.stderr.write('pass the real mini-league id to capture: --league=<id>\n');
  process.exit(1);
}
const MAX_ENTRIES = args['max-entries'] ? Number(args['max-entries']) : null;

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(scriptDir, '..');
const OUT_ROOT = args.out ? String(args.out) : join(repoRoot, 'var', 'season-archive', SEASON);
const ID_MAP_PATH =
  process.env['ARCHIVE_ID_MAP'] ?? join(repoRoot, 'var', 'season-archive', '.id-map.json');

// Synthetic ids start far above any id FPL has issued, so none can point at a
// real account.
const SYNTHETIC_ENTRY_BASE = 90_000_000;
const SYNTHETIC_LEAGUE_BASE = 99_000_000;

const idMap = await loadIdMap();
const SYNTHETIC_LEAGUE_ID = syntheticId(idMap.leagues, LEAGUE_ID, SYNTHETIC_LEAGUE_BASE);
const LEAGUE_DIR = join(OUT_ROOT, `league-${SYNTHETIC_LEAGUE_ID}`);
const LEAGUE_LABEL = `Archive league ${SEASON}`;

let lastRequestAt = 0;

async function loadIdMap() {
  try {
    const raw = JSON.parse(await readFile(ID_MAP_PATH, 'utf8'));
    return { entries: raw.entries ?? {}, leagues: raw.leagues ?? {} };
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
    return { entries: {}, leagues: {} };
  }
}

async function saveIdMap() {
  await writeJsonAtomic(ID_MAP_PATH, {
    note: 'Real FPL id -> synthetic id. Private: never commit.',
    ...idMap,
  });
}

// Look up a real id, or give it the next unused synthetic id.
function syntheticId(table, realId, base) {
  const known = table[String(realId)];
  if (typeof known === 'number') return known;
  const next = Math.max(base, ...Object.values(table)) + 1;
  table[String(realId)] = next;
  return next;
}

function entryId(realId) {
  return syntheticId(idMap.entries, realId, SYNTHETIC_ENTRY_BASE);
}

function anonymiseRows(section) {
  if (!section) return section;
  const results = (section.results ?? []).map((row) => {
    const id = entryId(row.entry);
    return {
      ...row,
      id,
      entry: id,
      entry_name: `Team ${id}`,
      player_name: `Manager ${id}`,
      club_badge_src: null,
    };
  });
  return { ...section, results };
}

function anonymiseStandings(page) {
  const league = page?.league && {
    ...page.league,
    id: SYNTHETIC_LEAGUE_ID,
    name: LEAGUE_LABEL,
    admin_entry:
      typeof page.league.admin_entry === 'number' ? entryId(page.league.admin_entry) : null,
    cup_league: null,
  };
  return {
    ...page,
    league,
    standings: anonymiseRows(page?.standings),
    new_entries: anonymiseRows(page?.new_entries),
  };
}

// Nothing reads entry.json, so keep only a synthetic identity.
function anonymiseEntry(entry, id) {
  return {
    id,
    name: `Team ${id}`,
    player_first_name: 'Manager',
    player_last_name: String(id),
    started_event: entry?.started_event ?? null,
  };
}

// Past seasons are read by nothing and fingerprint a manager.
function anonymiseHistory(history) {
  return { ...history, past: [] };
}

function anonymisePicks(picks, id) {
  const subs = picks.automatic_subs ?? [];
  return { ...picks, automatic_subs: subs.map((sub) => ({ ...sub, entry: id })) };
}

function log(msg) {
  process.stdout.write(`[${new Date().toISOString()}] ${msg}\n`);
}

function parseArgs(argv) {
  const out = {};
  for (const a of argv) {
    const m = a.match(/^--([^=]+)=(.+)$/);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

function nextGapMs() {
  return MIN_GAP_MS + Math.floor(Math.random() * (MAX_GAP_MS - MIN_GAP_MS + 1));
}

async function pace() {
  const wait = lastRequestAt + nextGapMs() - Date.now();
  if (wait > 0) await sleep(wait);
}

async function pathExists(p) {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

async function writeAtomic(filePath, buffer) {
  await mkdir(dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp-${process.pid}`;
  await writeFile(tmp, buffer);
  await rename(tmp, filePath);
}

async function writeJsonAtomic(filePath, data) {
  await writeAtomic(filePath, `${JSON.stringify(data, null, 2)}\n`);
}

async function writeGzipAtomic(filePath, data) {
  await writeAtomic(filePath, gzipSync(Buffer.from(JSON.stringify(data))));
}

// Returns parsed JSON, or null when allow404 and the resource is missing.
// Retries 429/5xx with exponential backoff (honouring Retry-After); throws on
// any other non-ok status so blockers surface loudly.
async function fetchJson(path, { allow404 = false } = {}) {
  const url = `${FPL_BASE}${path}`;
  let backoff = BACKOFF_BASE_MS;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    await pace();
    lastRequestAt = Date.now();
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    });
    lastRequestAt = Date.now();

    if (res.ok) return res.json();
    if (res.status === 404 && allow404) return null;

    if (res.status === 429 || res.status >= 500) {
      const retryAfter = Number(res.headers.get('retry-after'));
      const waitMs = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : backoff;
      log(`${res.status} on ${path} — attempt ${attempt}/${MAX_ATTEMPTS}, waiting ${waitMs}ms`);
      await sleep(waitMs);
      backoff = Math.min(backoff * 2, BACKOFF_CAP_MS);
      continue;
    }

    const body = await res.text().catch(() => '');
    throw new Error(`${res.status} ${res.statusText} on ${path} ${body.slice(0, 200)}`.trim());
  }
  throw new Error(`Giving up on ${path} after ${MAX_ATTEMPTS} attempts`);
}

// Fetch+write only when the target file is missing. Returns 'written',
// 'skipped', or 'missing' (404 with allow404).
async function captureFile(
  filePath,
  path,
  { gzip = false, allow404 = false, transform = (d) => d } = {}
) {
  if (await pathExists(filePath)) return 'skipped';
  const fetched = await fetchJson(path, { allow404 });
  if (fetched === null) return 'missing';
  const data = transform(fetched);
  if (gzip) await writeGzipAtomic(filePath, data);
  else await writeJsonAtomic(filePath, data);
  return 'written';
}

async function loadOrFetchBootstrap() {
  log('fetching bootstrap-static');
  const bootstrap = await fetchJson('/bootstrap-static/');
  await writeJsonAtomic(join(OUT_ROOT, 'bootstrap-static.json'), bootstrap);
  return bootstrap;
}

async function capturePartA(finalGws) {
  log(`Part A — backbone for ${finalGws.length} final gameweeks`);
  for (const gw of finalGws) {
    const gwDir = join(OUT_ROOT, `gw${gw}`);
    const live = await captureFile(join(gwDir, 'live.json.gz'), `/event/${gw}/live/`, {
      gzip: true,
    });
    const fixtures = await captureFile(join(gwDir, 'fixtures.json'), `/fixtures/?event=${gw}`);
    log(`gw${gw}: live=${live} fixtures=${fixtures}`);
  }
}

async function collectLeagueEntries() {
  log(`Part B — league ${LEAGUE_ID} standings`);
  const entryIds = [];
  let leagueName = null;
  let page = 1;
  for (;;) {
    const pageFile = join(LEAGUE_DIR, 'standings', `page-${page}.json`);
    const pageData = await fetchJson(
      `/leagues-classic/${LEAGUE_ID}/standings/?page_standings=${page}`
    );
    const results = pageData?.standings?.results ?? [];
    for (const row of results) {
      if (typeof row.entry === 'number') entryIds.push(row.entry);
    }
    await writeJsonAtomic(pageFile, anonymiseStandings(pageData));
    leagueName = LEAGUE_LABEL;
    log(`standings page ${page}: ${results.length} entries`);
    if (!pageData?.standings?.has_next) break;
    page += 1;
  }
  let unique = [...new Set(entryIds)];
  if (MAX_ENTRIES) unique = unique.slice(0, MAX_ENTRIES);
  await saveIdMap();
  return { entryIds: unique, leagueName, pages: page };
}

async function captureEntries(entryIds, finalGws) {
  let missingPicks = 0;
  for (let i = 0; i < entryIds.length; i++) {
    const id = entryIds[i];
    const syntheticEntryId = entryId(id);
    const entryDir = join(LEAGUE_DIR, 'entry', String(syntheticEntryId));
    const entryData = await fetchJson(`/entry/${id}/`);
    await writeJsonAtomic(
      join(entryDir, 'entry.json'),
      anonymiseEntry(entryData, syntheticEntryId)
    );
    const historyData = await fetchJson(`/entry/${id}/history/`);
    await writeJsonAtomic(join(entryDir, 'history.json'), anonymiseHistory(historyData));
    for (const gw of finalGws) {
      const result = await captureFile(
        join(entryDir, 'picks', `gw${gw}.json`),
        `/entry/${id}/event/${gw}/picks/`,
        { allow404: true, transform: (picks) => anonymisePicks(picks, syntheticEntryId) }
      );
      if (result === 'missing') missingPicks += 1;
    }
    if ((i + 1) % 10 === 0 || i + 1 === entryIds.length) {
      log(`entries ${i + 1}/${entryIds.length}`);
    }
  }
  return { missingPicks };
}

async function walkFiles(dir) {
  const found = [];
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return found;
  }
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      found.push(...(await walkFiles(full)));
    } else if (entry.name !== 'manifest.json' && !entry.name.includes('.tmp-')) {
      const info = await stat(full);
      found.push({
        path: relative(OUT_ROOT, full),
        bytes: info.size,
        modifiedAt: info.mtime.toISOString(),
      });
    }
  }
  return found;
}

function categorise(relPath) {
  if (relPath === 'bootstrap-static.json') return 'bootstrap';
  if (/^gw\d+\/live\.json\.gz$/.test(relPath)) return 'partA.live';
  if (/^gw\d+\/fixtures\.json$/.test(relPath)) return 'partA.fixtures';
  if (relPath.includes('/standings/')) return 'partB.standings';
  if (relPath.endsWith('/entry.json')) return 'partB.entries';
  if (relPath.endsWith('/history.json')) return 'partB.history';
  if (relPath.includes('/picks/')) return 'partB.picks';
  return 'other';
}

async function writeManifest(bootstrap, finalGws, pendingGws, league, missingPicks) {
  const files = await walkFiles(OUT_ROOT);
  const byCategory = {};
  let totalBytes = 0;
  for (const file of files) {
    const cat = categorise(file.path);
    byCategory[cat] = byCategory[cat] ?? { files: 0, bytes: 0 };
    byCategory[cat].files += 1;
    byCategory[cat].bytes += file.bytes;
    totalBytes += file.bytes;
  }

  const totalEvents = bootstrap.events?.length ?? 0;
  const complete = pendingGws.length === 0 && finalGws.length === totalEvents;
  const gameweekNote = complete
    ? `Season complete — all ${totalEvents} gameweeks captured (finished and data-checked).`
    : `Pending until a later top-up run: ${pendingGws.join(', ') || '(none)'}.`;

  const manifest = {
    season: SEASON,
    generatedAt: new Date().toISOString(),
    source: `${FPL_BASE} (public API, direct)`,
    userAgent: USER_AGENT,
    bootstrap: {
      players: bootstrap.elements?.length ?? 0,
      teams: bootstrap.teams?.length ?? 0,
      events: bootstrap.events?.length ?? 0,
    },
    gameweeks: {
      complete,
      capturedCount: finalGws.length,
      totalEvents,
      captured: finalGws,
      pending: pendingGws,
      note: gameweekNote,
    },
    league: {
      id: SYNTHETIC_LEAGUE_ID,
      name: league.leagueName,
      standingsPages: league.pages,
      entryCount: league.entryIds.length,
      missingPicks,
    },
    totals: {
      fileCount: files.length,
      totalBytes,
      byCategory,
    },
    files,
  };
  await writeJsonAtomic(join(OUT_ROOT, 'manifest.json'), manifest);
  return manifest;
}

async function main() {
  await mkdir(OUT_ROOT, { recursive: true });
  log(`archiving season ${SEASON} → ${OUT_ROOT}`);

  const bootstrap = await loadOrFetchBootstrap();
  const events = bootstrap.events ?? [];
  const finalGws = events
    .filter((e) => e.finished === true && e.data_checked === true)
    .map((e) => e.id)
    .sort((a, b) => a - b);
  const pendingGws = events
    .filter((e) => !(e.finished === true && e.data_checked === true))
    .map((e) => e.id)
    .sort((a, b) => a - b);

  log(`final gameweeks: ${finalGws.join(', ') || '(none)'}`);
  log(`pending gameweeks: ${pendingGws.join(', ') || '(none)'}`);

  await capturePartA(finalGws);
  const league = await collectLeagueEntries();
  log(`league entries to capture: ${league.entryIds.length}`);
  const { missingPicks } = await captureEntries(league.entryIds, finalGws);

  const manifest = await writeManifest(bootstrap, finalGws, pendingGws, league, missingPicks);
  log(
    `done — ${manifest.totals.fileCount} files, ${(manifest.totals.totalBytes / 1_048_576).toFixed(1)} MB, ${finalGws.length} gameweeks, ${league.entryIds.length} entries`
  );
}

main().catch((err) => {
  log(`fatal: ${err.stack ?? err.message}`);
  if (String(err.message).includes('host_not_allowed') || String(err.message).startsWith('403')) {
    log(
      'hint: this network cannot reach fantasy.premierleague.com — run from a host with FPL access.'
    );
  }
  process.exit(1);
});
