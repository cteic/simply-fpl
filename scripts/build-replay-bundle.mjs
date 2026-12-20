#!/usr/bin/env node
// Build the static replay bundle the /replay route loads in the browser.
//
// The manager in the replay is synthetic. Player, fixture and points data
// come from the public FPL feeds archived under var/season-archive/<season>/
// (bootstrap-static.json and gw<N>/{live.json.gz,fixtures.json}). The squad,
// transfers, captaincy, ranks and the manager's identity are made up here,
// so the bundle carries no real manager's name, team name, entry id or picks.
//
// The output is committed under apps/web/public/replay/<season>/ and ships
// with the normal web deploy. The build is deterministic: the same archive
// always produces byte-identical files.
//
// Each per-GW file holds only the fields the live-rank dashboard reads:
//   - picks    (synthetic picks in FPL's picks shape)
//   - live     (FplLiveGameweek with slim explain payloads)
//   - fixtures (fixtures for that GW)
//   - history  (the synthetic history row for that GW)
//
// Usage:
//   node scripts/build-replay-bundle.mjs
//   node scripts/build-replay-bundle.mjs --season=2025-26
//   pnpm exec prettier --write apps/web/public/replay/2025-26
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '..');

const args = parseArgs(process.argv.slice(2));
const SEASON = args.season ?? '2025-26';

const ARCHIVE_ROOT = join(REPO_ROOT, 'var', 'season-archive', SEASON);
const OUT_ROOT = join(REPO_ROOT, 'apps', 'web', 'public', 'replay', SEASON);

// The demo manager. Entry id 0 and league id 0 do not exist in FPL, so
// neither can point at a real account.
const DEMO_ENTRY = {
  id: 0,
  name: 'Demo FC',
  player_first_name: 'Demo',
  player_last_name: 'Manager',
};
const DEMO_LEAGUE_ID = 0;
const SEED = 20252026;

// FPL squad rules.
const SQUAD_SHAPE = { 1: 2, 2: 5, 3: 5, 4: 3 };
const MIN_STARTERS = { 1: 1, 2: 3, 3: 2, 4: 1 };
const MAX_PER_CLUB = 3;
const BUDGET = 1000;
const CHEAPEST_PLAYER = 40;
const FORM_WINDOW = 3;

// Spread of one gameweek's score around the average, in points. Turns the
// demo manager's points into believable ranks.
const GW_SCORE_SD = 14;
// How much one manager's weekly scores move together. A strong manager keeps
// scoring well, so the spread of season totals grows faster than the square
// root of the gameweeks played. Without it, 38 gameweeks gave a spread of 86
// points and a 36-point week moved the demo manager two million places.
const SKILL_CORRELATION = 0.15;

function parseArgs(argv) {
  const out = {};
  for (const a of argv) {
    const m = a.match(/^--([^=]+)=(.+)$/);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

function log(msg) {
  process.stdout.write(`[build-replay-bundle] ${msg}\n`);
}

async function readJson(path) {
  return JSON.parse(await readFile(path, 'utf8'));
}

async function readJsonGz(path) {
  const buf = await readFile(path);
  return JSON.parse(gunzipSync(buf).toString('utf8'));
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Abramowitz and Stegun 7.1.26: enough precision for a demo rank.
function normalCdf(z) {
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const poly =
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t;
  return 0.5 * (1 + sign * (1 - poly * Math.exp(-x * x)));
}

function rankFor(totalPlayers, z) {
  return Math.max(1, Math.round(totalPlayers * (1 - normalCdf(z))));
}

// Spread of the field's season totals after `gw` gameweeks, in points. Rounded
// so the replay rebuilds the same field from the manifest.
function fieldSd(gw) {
  const sd = GW_SCORE_SD * Math.sqrt(gw * (1 + SKILL_CORRELATION * (gw - 1)));
  return Math.round(sd * 100) / 100;
}

function slimBootstrap(boot) {
  return {
    chips: boot.chips ?? [],
    events: (boot.events ?? []).map((e) => ({
      id: e.id,
      name: e.name,
      deadline_time: e.deadline_time,
      average_entry_score: e.average_entry_score,
      highest_score: e.highest_score,
      finished: e.finished,
    })),
    game_settings: boot.game_settings ?? {},
    game_config: boot.game_config ?? {},
    phases: boot.phases ?? [],
    teams: boot.teams ?? [],
    total_players: boot.total_players ?? 0,
    element_stats: boot.element_stats ?? [],
    element_types: boot.element_types ?? [],
    elements: (boot.elements ?? []).map((p) => ({
      id: p.id,
      web_name: p.web_name,
      team: p.team,
      element_type: p.element_type,
      selected_by_percent: p.selected_by_percent ?? '0',
      now_cost: p.now_cost ?? 0,
      total_points: p.total_points ?? 0,
      photo: p.photo ?? '',
      code: p.code ?? 0,
      first_name: p.first_name ?? '',
      second_name: p.second_name ?? '',
    })),
  };
}

function slimLive(live) {
  if (!live || !Array.isArray(live.elements)) return { elements: [] };
  const elements = live.elements.map((el) => ({
    id: el.id,
    stats: {
      minutes: el.stats?.minutes ?? 0,
      goals_scored: el.stats?.goals_scored ?? 0,
      assists: el.stats?.assists ?? 0,
      clean_sheets: el.stats?.clean_sheets ?? 0,
      goals_conceded: el.stats?.goals_conceded ?? 0,
      yellow_cards: el.stats?.yellow_cards ?? 0,
      red_cards: el.stats?.red_cards ?? 0,
      saves: el.stats?.saves ?? 0,
      bonus: el.stats?.bonus ?? 0,
      bps: el.stats?.bps ?? 0,
      total_points: el.stats?.total_points ?? 0,
    },
    explain: (el.explain ?? []).map((ex) => ({
      fixture: ex.fixture,
      stats: [],
    })),
  }));
  return { elements };
}

async function listGameweeks() {
  const entries = await readdir(ARCHIVE_ROOT, { withFileTypes: true });
  return entries
    .filter((d) => d.isDirectory() && /^gw\d+$/.test(d.name))
    .map((d) => Number(d.name.slice(2)))
    .filter((n) => Number.isFinite(n) && n >= 1 && n <= 38)
    .sort((a, b) => a - b);
}

function statsByElement(live) {
  const map = new Map();
  for (const el of live.elements) map.set(el.id, el.stats);
  return map;
}

// Points over the FORM_WINDOW gameweeks before `gw`.
function formOf(id, gw, statsByGw) {
  let sum = 0;
  for (let g = Math.max(1, gw - FORM_WINDOW); g < gw; g += 1) {
    sum += statsByGw.get(g)?.get(id)?.total_points ?? 0;
  }
  return sum;
}

function clubCounts(squad, players) {
  const counts = new Map();
  for (const id of squad) {
    const club = players.get(id).team;
    counts.set(club, (counts.get(club) ?? 0) + 1);
  }
  return counts;
}

function squadCost(squad, players) {
  return squad.reduce((sum, id) => sum + players.get(id).now_cost, 0);
}

// A seeded pick of 15 players who started GW1, within FPL's squad rules.
function pickOpeningSquad(players, gw1Stats, rand) {
  const squad = [];
  for (const type of [1, 2, 3, 4]) {
    const pool = [...players.values()]
      .filter((p) => p.element_type === type && (gw1Stats.get(p.id)?.minutes ?? 0) >= 60)
      .sort((a, b) => a.id - b.id);
    let picked = 0;
    while (picked < SQUAD_SHAPE[type]) {
      if (pool.length === 0) throw new Error(`not enough GW1 starters for type ${type}`);
      const [candidate] = pool.splice(Math.floor(rand() * pool.length), 1);
      const counts = clubCounts(squad, players);
      if ((counts.get(candidate.team) ?? 0) >= MAX_PER_CLUB) continue;
      const slotsLeft = 15 - squad.length - 1;
      const cost = squadCost([...squad, candidate.id], players);
      if (cost + slotsLeft * CHEAPEST_PLAYER > BUDGET) continue;
      squad.push(candidate.id);
      picked += 1;
    }
  }
  return squad;
}

// One transfer a week: the squad's worst-form player out for the best-form
// player in the same position who fits the club limit and the budget.
function makeTransfer(squad, gw, players, statsByGw) {
  const form = (id) => formOf(id, gw, statsByGw);
  const outId = [...squad].sort((a, b) => form(a) - form(b) || a - b)[0];
  const out = players.get(outId);
  const counts = clubCounts(squad, players);
  counts.set(out.team, counts.get(out.team) - 1);
  const costWithout = squadCost(squad, players) - out.now_cost;
  const lastGw = statsByGw.get(gw - 1);
  const incoming = [...players.values()]
    .filter(
      (p) =>
        p.element_type === out.element_type &&
        !squad.includes(p.id) &&
        (counts.get(p.team) ?? 0) < MAX_PER_CLUB &&
        costWithout + p.now_cost <= BUDGET &&
        (lastGw?.get(p.id)?.minutes ?? 0) > 0
    )
    .sort((a, b) => form(b.id) - form(a.id) || a.id - b.id)[0];
  if (!incoming || form(incoming.id) <= form(outId)) return { squad, transfers: 0 };
  return { squad: squad.map((id) => (id === outId ? incoming.id : id)), transfers: 1 };
}

// Starting XI by form within FPL's formation minimums, then the bench.
function selectLineup(squad, gw, players, statsByGw, openingOrder) {
  const score = (id) =>
    gw === 1 ? -openingOrder.indexOf(id) : formOf(id, gw, statsByGw) * 1000 - id / 1000;
  const byScore = (a, b) => score(b) - score(a);
  const typeOf = (id) => players.get(id).element_type;
  const keepers = squad.filter((id) => typeOf(id) === 1).sort(byScore);
  const outfield = squad.filter((id) => typeOf(id) !== 1).sort(byScore);
  const starters = [keepers[0]];
  for (const type of [2, 3, 4]) {
    starters.push(...outfield.filter((id) => typeOf(id) === type).slice(0, MIN_STARTERS[type]));
  }
  for (const id of outfield) {
    if (starters.length === 11) break;
    if (!starters.includes(id)) starters.push(id);
  }
  const bench = [keepers[1], ...outfield.filter((id) => !starters.includes(id))];
  starters.sort((a, b) => typeOf(a) - typeOf(b) || byScore(a, b));
  const captains = starters.filter((id) => typeOf(id) !== 1).sort(byScore);
  return { starters, bench, captain: captains[0], vice: captains[1] };
}

function formationValid(ids, players) {
  const count = (type) => ids.filter((id) => players.get(id).element_type === type).length;
  return (
    count(1) === 1 &&
    count(2) >= MIN_STARTERS[2] &&
    count(3) >= MIN_STARTERS[3] &&
    count(4) >= MIN_STARTERS[4]
  );
}

// FPL's automatic substitutions, used for the settled gameweek score.
function applyAutoSubs(lineup, stats, players) {
  const played = (id) => (stats.get(id)?.minutes ?? 0) > 0;
  const xi = [...lineup.starters];
  const bench = [...lineup.bench];
  for (let i = 0; i < xi.length; i += 1) {
    if (played(xi[i])) continue;
    for (let j = 0; j < bench.length; j += 1) {
      const sub = bench[j];
      if (!played(sub)) continue;
      const trial = xi.map((id, k) => (k === i ? sub : id));
      if (!formationValid(trial, players)) continue;
      bench[j] = xi[i];
      xi[i] = sub;
      break;
    }
  }
  return { xi, bench };
}

function scoreGameweek(lineup, stats, players) {
  const { xi, bench } = applyAutoSubs(lineup, stats, players);
  const pts = (id) => stats.get(id)?.total_points ?? 0;
  const captainPlayed = (stats.get(lineup.captain)?.minutes ?? 0) > 0;
  const doubled = captainPlayed ? lineup.captain : lineup.vice;
  const points = xi.reduce((sum, id) => sum + pts(id) * (id === doubled ? 2 : 1), 0);
  const benchPoints = bench.reduce((sum, id) => sum + pts(id), 0);
  return { points, benchPoints };
}

function picksPayload(lineup, players) {
  const order = [...lineup.starters, ...lineup.bench];
  return order.map((id, index) => {
    const isCaptain = id === lineup.captain;
    const multiplier = isCaptain ? 2 : 1;
    return {
      element: id,
      position: index + 1,
      multiplier: index >= 11 ? 0 : multiplier,
      is_captain: isCaptain,
      is_vice_captain: id === lineup.vice,
      element_type: players.get(id).element_type,
    };
  });
}

async function main() {
  log(`season=${SEASON} entry=${DEMO_ENTRY.id} (synthetic)`);
  await mkdir(OUT_ROOT, { recursive: true });

  const bootstrap = await readJson(join(ARCHIVE_ROOT, 'bootstrap-static.json'));
  const slimBoot = slimBootstrap(bootstrap);
  await writeFile(join(OUT_ROOT, 'bootstrap.json'), JSON.stringify(slimBoot));
  log(
    `wrote bootstrap.json (${slimBoot.elements.length} players, ${slimBoot.events.length} events)`
  );

  const players = new Map(slimBoot.elements.map((p) => [p.id, p]));
  const averages = new Map(slimBoot.events.map((e) => [e.id, e.average_entry_score ?? 0]));
  const totalPlayers = slimBoot.total_players;

  const gws = await listGameweeks();
  log(`found gws: ${gws.join(', ')}`);

  const liveByGw = new Map();
  const statsByGw = new Map();
  for (const gw of gws) {
    const live = slimLive(await readJsonGz(join(ARCHIVE_ROOT, `gw${gw}`, 'live.json.gz')));
    liveByGw.set(gw, live);
    statsByGw.set(gw, statsByElement(live));
  }

  const openingOrder = pickOpeningSquad(players, statsByGw.get(gws[0]), mulberry32(SEED));
  let squad = [...openingOrder];
  let totalPoints = 0;
  let fieldMean = 0;
  const ranksByGw = {};
  let lastHistory = null;

  for (const gw of gws) {
    let transfers = 0;
    if (gw > gws[0]) {
      const result = makeTransfer(squad, gw, players, statsByGw);
      squad = result.squad;
      transfers = result.transfers;
    }
    const lineup = selectLineup(squad, gw, players, statsByGw, openingOrder);
    const { points, benchPoints } = scoreGameweek(lineup, statsByGw.get(gw), players);
    const average = averages.get(gw) ?? 0;
    totalPoints += points;
    fieldMean += average;
    // The field's totals after this gameweek: normal around the running
    // average. The replay rebuilds this same field from the manifest, so its
    // live rank lands on this settled rank at full time.
    const field = { mean: fieldMean, sd: fieldSd(gw) };

    const gwRank = rankFor(totalPlayers, (points - average) / GW_SCORE_SD);
    const overallRank = rankFor(totalPlayers, (totalPoints - field.mean) / field.sd);
    const value = squadCost(squad, players);
    const history = {
      event: gw,
      points,
      total_points: totalPoints,
      rank: gwRank,
      rank_sort: gwRank,
      overall_rank: overallRank,
      percentile_rank: Math.max(1, Math.ceil((overallRank / totalPlayers) * 100)),
      bank: Math.max(0, BUDGET - value),
      value,
      event_transfers: transfers,
      event_transfers_cost: 0,
      points_on_bench: benchPoints,
    };
    lastHistory = history;
    ranksByGw[gw] = { overall_rank: overallRank, total_points: totalPoints, points, field };

    const fixtures = await readJson(join(ARCHIVE_ROOT, `gw${gw}`, 'fixtures.json'));
    const payload = {
      gw,
      picks: {
        active_chip: null,
        automatic_subs: [],
        entry_history: history,
        picks: picksPayload(lineup, players),
      },
      live: liveByGw.get(gw),
      fixtures,
      history,
    };
    await writeFile(join(OUT_ROOT, `gw${gw}.json`), JSON.stringify(payload));
  }
  log(`wrote ${gws.length} per-GW files`);

  const lastEvent = slimBoot.events.find((e) => e.id === gws[gws.length - 1]);
  const manifest = {
    season: SEASON,
    leagueId: DEMO_LEAGUE_ID,
    entryId: DEMO_ENTRY.id,
    entry: {
      ...DEMO_ENTRY,
      summary_overall_points: lastHistory?.total_points ?? 0,
      summary_overall_rank: lastHistory?.overall_rank ?? 0,
      summary_event_points: lastHistory?.points ?? 0,
      summary_event_rank: lastHistory?.rank ?? null,
    },
    gameweeks: gws,
    rankedCount: totalPlayers,
    ranksByGw,
    synthetic: true,
    // Fixed, so a rebuild from the same archive is byte-identical.
    generatedAt: lastEvent?.deadline_time ?? `${SEASON}`,
  };
  await writeFile(join(OUT_ROOT, 'manifest.json'), JSON.stringify(manifest, null, 2));
  log(
    `wrote manifest.json (${manifest.entry.summary_overall_points} pts, ` +
      `final rank ${manifest.entry.summary_overall_rank})`
  );
  log('done');
}

await main();
