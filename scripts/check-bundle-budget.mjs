#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { gzipSync } from 'node:zlib';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const REPO_ROOT = resolve(__dirname, '..');
const WEB_DIR = join(REPO_ROOT, 'apps', 'web');

// --next-dir  measure another build, e.g. a checkout of the base branch
// --json      write the measurements to a file
// --base      a --json file from the base branch; adds a "vs base" column
// --markdown  write the table to a file, for a PR comment or job summary
const { values: ARGS } = parseArgs({
  options: {
    'next-dir': { type: 'string' },
    json: { type: 'string' },
    base: { type: 'string' },
    markdown: { type: 'string' },
  },
});
const NEXT_DIR = ARGS['next-dir'] ? resolve(ARGS['next-dir']) : join(WEB_DIR, '.next');

const BUDGETS = {
  // Measured from prerendered HTML on Next 16.4 (464.6 kB and 450.2 kB
  // locally). CI runs ~3-5 kB higher, so each budget has ~10 kB headroom.
  //
  // Raised from 475 and 460 on 2026-11-30 for React Compiler, which adds its
  // memo cache code to every compiled component: +20.2 kB on / and +20.0 kB on
  // /h2h, gzipped. Now 495.1 kB and 479.1 kB locally, plus the same ~10 kB,
  // rounded up. Trade-off: cteic/foundry
  // benchmarks/notes/2026-11-27-react-compiler-simply-fpl.md
  '/': 506 * 1024,
  '/h2h': 490 * 1024,
};

// Every .js file under .next/static, gzipped. The route budgets above only see
// first-load chunks, so growth in a lazy-loaded chunk would pass them unnoticed.
// Measured at 753.5 kB on Next 16.4 (same figure locally and in CI), plus 2%.
const TOTAL_NAME = 'All client JS';
//
// Raised from 769 on 2026-11-27. CI measured 773.9 kB, up 8.2 kB on dev's
// 765.7. About 4.3 kB of that is 33 new strings in each of seven locale files,
// six of which are lazily loaded, so no user downloads more than one; the rest
// is the live alerts, season chart and rank targets on the home route. Both
// route budgets above still pass. 773.9 plus the same 2%.
//
// Raised from 789 on 2026-11-30 for React Compiler: +49.5 kB gzipped across
// all client JS. Now 826.2 kB locally, plus the same 2%, rounded. Trade-off:
// cteic/foundry benchmarks/notes/2026-11-27-react-compiler-simply-fpl.md
//
// Raised from 843 on 2026-12-08 for the @cteic/eslint-config v3 lint rules.
// Their size and complexity limits split 462 source files into 495, and each
// extra module boundary costs a little gzipped overhead: +6.5 kB across all
// client JS. No dependency was added and no feature grew. Both route budgets
// above still pass, and `/` first load came down by 1016 B, so nothing a
// single page downloads got heavier. Now 849.5 kB, which local and CI measure
// identically, plus the same 2%, rounded.
//
// Raised from 866 on 2026-12-22 for the Touchline 98 theme: +20.0 kB across
// all client JS, measured in CI against dev's 846.0 kB. That is the landing
// page, pitch, league table, dock and Frank column, plus about 60 new strings
// in each of seven locale files, six of which are lazily loaded. Both route
// budgets above still pass unchanged. CI measured 866.0 kB, 5 B over the old
// budget. Now 865.9 kB, plus the same 2%, rounded.
const TOTAL_BUDGET = 884 * 1024;

const KB = 1024;

function formatBytes(bytes) {
  if (bytes < KB) return `${bytes} B`;
  return `${(bytes / KB).toFixed(1)} kB`;
}

function formatDelta(delta) {
  const sign = delta > 0 ? '+' : delta < 0 ? '-' : '';
  const abs = Math.abs(delta);
  if (abs < KB) return `${sign}${abs} B`;
  return `${sign}${(abs / KB).toFixed(1)} kB`;
}

// Next 16 no longer writes app-build-manifest.json, so read the script tags
// from each route's prerendered HTML: that is exactly the JS a first load fetches.
function htmlPathForRoute(route) {
  if (route === '/') return join(NEXT_DIR, 'server', 'app', 'index.html');
  return join(NEXT_DIR, 'server', 'app', `${route.slice(1)}.html`);
}

async function ensureBuild() {
  if (existsSync(NEXT_DIR) && existsSync(join(NEXT_DIR, 'build-manifest.json'))) {
    console.log(`Reusing existing build at ${NEXT_DIR}`);
    return;
  }
  console.log('No .next/ build found — running `next build`…');
  const result = spawnSync('pnpm', ['--filter', '@simplyfpl/web', 'build'], {
    cwd: REPO_ROOT,
    stdio: 'inherit',
    env: process.env,
  });
  if (result.status !== 0) {
    console.error('next build failed');
    process.exit(result.status ?? 1);
  }
}

async function routeScripts(route) {
  const htmlPath = htmlPathForRoute(route);
  if (!existsSync(htmlPath)) return null;
  const html = await readFile(htmlPath, 'utf8');
  // Skip noModule polyfills: modern browsers never download them.
  return [...html.matchAll(/<script\b[^>]*>/g)]
    .map((m) => m[0])
    .filter((tag) => !/\bnoModule\b/i.test(tag))
    .map((tag) => tag.match(/src="\/_next\/(static\/[^"]+\.js)"/)?.[1])
    .filter((src) => src !== undefined);
}

async function gzippedSize(relPath) {
  const buf = await readFile(join(NEXT_DIR, relPath));
  return gzipSync(buf).byteLength;
}

async function firstLoadGzipped(route) {
  const scripts = await routeScripts(route);
  if (!scripts || scripts.length === 0) return null;
  const all = Array.from(new Set(scripts));
  let total = 0;
  for (const chunk of all) {
    total += await gzippedSize(chunk);
  }
  return total;
}

async function jsFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true, recursive: true });
  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.js'))
    .map((entry) => join(entry.parentPath, entry.name));
}

async function totalGzipped() {
  let total = 0;
  for (const file of await jsFiles(join(NEXT_DIR, 'static'))) {
    total += gzipSync(await readFile(file)).byteLength;
  }
  return total;
}

function isMeasurement(value) {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof value.name === 'string' &&
    typeof value.size === 'number'
  );
}

// Returns name -> gzipped bytes for the base branch, or null without --base.
async function readBaseSizes() {
  if (!ARGS.base) return null;
  const parsed = JSON.parse(await readFile(ARGS.base, 'utf8'));
  if (!Array.isArray(parsed)) throw new Error(`${ARGS.base} is not a list of measurements`);
  return new Map(parsed.filter(isMeasurement).map((m) => [m.name, m.size]));
}

function baseCell(baseSizes, row) {
  const base = baseSizes.get(row.name);
  if (base === undefined) return 'new';
  const diff = row.size - base;
  if (diff === 0) return 'no change';
  return `${formatDelta(diff)} (${((diff / base) * 100).toFixed(2)}%)`;
}

function renderTable(rows, baseSizes) {
  const lines = baseSizes
    ? [
        '| Measured | JS (gz) | vs base | Budget | Delta | Status |',
        '| --- | ---: | ---: | ---: | ---: | :---: |',
      ]
    : ['| Measured | JS (gz) | Budget | Delta | Status |', '| --- | ---: | ---: | ---: | :---: |'];
  for (const r of rows) {
    const name = r.name.startsWith('/') ? `\`${r.name}\` first load` : r.name;
    const base = baseSizes ? ` ${baseCell(baseSizes, r)} |` : '';
    lines.push(
      `| ${name} | ${formatBytes(r.size)} |${base} ${formatBytes(r.budget)} | ${formatDelta(r.delta)} | ${r.status} |`
    );
  }
  return lines.join('\n');
}

async function main() {
  if (!ARGS['next-dir']) await ensureBuild();

  const rows = [];
  let overBudget = false;
  const missing = [];

  for (const [route, budget] of Object.entries(BUDGETS)) {
    const key = htmlPathForRoute(route);
    const size = await firstLoadGzipped(route);
    if (size == null) {
      missing.push({ route, key });
      continue;
    }
    const delta = size - budget;
    const status = delta <= 0 ? 'PASS' : 'FAIL';
    if (delta > 0) overBudget = true;
    rows.push({ name: route, size, budget, delta, status });
  }

  const total = await totalGzipped();
  const totalDelta = total - TOTAL_BUDGET;
  if (totalDelta > 0) overBudget = true;
  rows.push({
    name: TOTAL_NAME,
    size: total,
    budget: TOTAL_BUDGET,
    delta: totalDelta,
    status: totalDelta <= 0 ? 'PASS' : 'FAIL',
  });

  const table = renderTable(rows, await readBaseSizes());
  console.log('');
  console.log(table);
  console.log('');

  if (ARGS.json) await writeFile(ARGS.json, `${JSON.stringify(rows, null, 2)}\n`);
  if (ARGS.markdown) await writeFile(ARGS.markdown, `${table}\n`);

  if (missing.length > 0) {
    console.warn('Warning: no prerendered HTML found for routes:');
    for (const m of missing) console.warn(`  - ${m.route} (looked for: ${m.key})`);
    console.warn('');
  }

  if (overBudget) {
    console.error('Bundle size budget exceeded.');
    console.error(
      'One or more rows exceed their gzipped JS budget. ' +
        'See the table above for the offending routes.'
    );
    console.error(
      `Budgets are defined in scripts/check-bundle-budget.mjs (BUDGETS). ` +
        `Reduce bundle size (dynamic import, lazy-load, drop deps) or raise the budget there.`
    );
    process.exit(1);
  }

  console.log('All routes within budget.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
