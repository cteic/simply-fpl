#!/usr/bin/env node
/**
 * A stand-in for the FPL API, for device E2E runs. Point the worker at it with
 * FPL_BASE_URL and the app gets the same synthetic data the web E2E suite uses:
 * team 1 ("FPL Test FC") in leagues 314, 1001 and 200001, at gameweek 37.
 *
 *   node scripts/fpl-stub.mjs            # serves on port 8788
 *   FPL_STUB_PORT=9000 node scripts/fpl-stub.mjs
 *
 * An unknown path answers 404 with FPL's own body, so the app shows its real
 * error states rather than a hang.
 */
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const FIXTURES_DIR = join(dirname(fileURLToPath(import.meta.url)), '../apps/web/e2e/fixtures/fpl');
const PORT = Number(process.env.FPL_STUB_PORT ?? 8788);

// Each FPL path the worker calls, mapped to the fixture file that answers it.
const ROUTES = [
  [/^\/bootstrap-static\/$/, () => 'bootstrap-static.json'],
  [/^\/fixtures\/$/, () => 'fixtures-37-battle.json'],
  [/^\/entry\/(\d+)\/$/, ([id]) => `entry-${id}.json`],
  [/^\/entry\/(\d+)\/history\/$/, ([id]) => `entry-${id}-history.json`],
  [/^\/entry\/(\d+)\/event\/(\d+)\/picks\/$/, ([id, gw]) => `entry-${id}-event-${gw}-picks.json`],
  [/^\/event\/(\d+)\/live\/$/, ([gw]) => `event-${gw}-live.json`],
  [/^\/leagues-classic\/(\d+)\/standings\/$/, ([id]) => `leagues-classic-${id}.json`],
];

function fixtureFor(pathname) {
  for (const [pattern, file] of ROUTES) {
    const match = pattern.exec(pathname);
    if (match) return file(match.slice(1));
  }
  return null;
}

function send(response, status, body) {
  response.writeHead(status, { 'content-type': 'application/json' });
  response.end(body);
}

const NOT_FOUND = JSON.stringify({ detail: 'Not found.' });

const server = createServer(async (request, response) => {
  const { pathname } = new URL(request.url ?? '/', 'http://stub');
  if (pathname === '/health') {
    send(response, 200, '{"ok":true}');
    return;
  }
  const file = fixtureFor(pathname.endsWith('/') ? pathname : `${pathname}/`);
  if (file === null) {
    send(response, 404, NOT_FOUND);
    return;
  }
  try {
    send(response, 200, await readFile(join(FIXTURES_DIR, file), 'utf8'));
  } catch {
    send(response, 404, NOT_FOUND);
  }
});

server.listen(PORT, () => {
  console.log(`FPL stub on http://localhost:${PORT}, serving ${FIXTURES_DIR}`);
});
