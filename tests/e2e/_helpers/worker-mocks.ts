import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Page, Route } from '@playwright/test';

export const WORKER_URL = process.env['NEXT_PUBLIC_API_URL'] ?? 'http://localhost:8787';
const WORKER_WS_URL = WORKER_URL.replace(/^http/, 'ws');

const FIXTURES_DIR = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../../apps/web/e2e/fixtures/fpl'
);

function readFixture(name: string): string {
  return readFileSync(resolve(FIXTURES_DIR, name), 'utf8');
}

function jsonResponse(body: string) {
  return { status: 200, contentType: 'application/json', body } as const;
}

const KIT_PLACEHOLDER_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="110" height="110">' +
  '<path d="M8 8h12l2 4v8H6v-8l2-4z" fill="#9CA3AF"/>' +
  '<path d="M11 8v12M17 8v12" stroke="white" stroke-width="1.3"/>' +
  '</svg>';

function kitPlaceholderResponse() {
  return { status: 200, contentType: 'image/svg+xml', body: KIT_PLACEHOLDER_SVG } as const;
}

type UnmockedCallListener = (call: string) => void;

interface UnmockedCallLog {
  calls: string[];
  listeners: UnmockedCallListener[];
}

const unmockedCallLogs = new WeakMap<Page, UnmockedCallLog>();

function unmockedCallLogFor(page: Page): UnmockedCallLog {
  const existing = unmockedCallLogs.get(page);
  if (existing) return existing;
  const created: UnmockedCallLog = { calls: [], listeners: [] };
  unmockedCallLogs.set(page, created);
  return created;
}

/**
 * Calls `listener` for every worker request on `page` that no mock answers,
 * including any made before subscribing. Nothing runs on the worker port in
 * E2E, so an unanswered request used to reach a closed port and log a network
 * error only sometimes, depending on timing and browser.
 */
export function onUnmockedWorkerCall(page: Page, listener: UnmockedCallListener): void {
  const log = unmockedCallLogFor(page);
  log.calls.forEach(listener);
  log.listeners.push(listener);
}

function rejectUnmockedCall(page: Page, route: Route) {
  const request = route.request();
  const call = `${request.method()} ${request.url()}`;
  const log = unmockedCallLogFor(page);
  log.calls.push(call);
  log.listeners.forEach((listener) => listener(call));

  const origin = request.headers()['origin'];
  return route.fulfill({
    status: 501,
    contentType: 'text/plain',
    headers: origin
      ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Credentials': 'true' }
      : {},
    body: `No E2E mock for ${call}. Add one in tests/e2e/_helpers/worker-mocks.ts.`,
  });
}

export async function installWorkerMocks(page: Page): Promise<void> {
  const bootstrap = readFixture('bootstrap-static.json');
  const liveEvent37 = readFixture('event-37-live.json');
  const entry1 = readFixture('entry-1.json');
  const entry1Picks = readFixture('entry-1-event-37-picks.json');
  const entry1History = readFixture('entry-1-history.json');
  const league314 = readFixture('leagues-classic-314.json');

  // FPL's points-to-rank curve for the gameweek before the fixtures' GW37. Every
  // page asks for it through the nav bar's live-rank pill, so without a mock the
  // request falls through to a real worker that is not running in CI, and the
  // browser logs a network error that the no-errors assertions then catch.
  const rankCurvePayload = JSON.stringify({
    gw: 36,
    rankedCount: 11_000_000,
    builtAt: '2026-05-15T00:00:00.000Z',
    points: [
      { totalPoints: 2700, rank: 1 },
      { totalPoints: 2500, rank: 10_000 },
      { totalPoints: 2350, rank: 100_000 },
      { totalPoints: 2200, rank: 500_000 },
      { totalPoints: 2100, rank: 1_000_000 },
      { totalPoints: 1950, rank: 2_500_000 },
      { totalPoints: 1800, rank: 5_000_000 },
      { totalPoints: 1500, rank: 8_500_000 },
      { totalPoints: 900, rank: 10_800_000 },
    ],
  });

  const statusPayload = JSON.stringify({
    worker: 'ok',
    kv: 'ok',
    fpl: 'ok',
    durable_object: 'ok',
    version: 'test-1.0.0',
    timestamp: '2026-05-15T23:00:00.000Z',
  });

  const snapshotPayload = JSON.stringify({
    bootstrap: JSON.parse(bootstrap),
    entry: JSON.parse(entry1),
    picks: JSON.parse(entry1Picks),
    gw: 37,
  });

  await page.routeWebSocket(`${WORKER_WS_URL}/live/ws*`, (ws) => {
    ws.send(
      JSON.stringify({
        type: 'snapshot',
        ts: Date.now(),
        elements: [],
        gw: 37,
      })
    );
  });

  await page.route(`${WORKER_URL}/**`, (route: Route) => {
    const pathname = new URL(route.request().url()).pathname;

    if (pathname === '/status') return route.fulfill(jsonResponse(statusPayload));
    if (pathname === '/fpl/bootstrap-static/') return route.fulfill(jsonResponse(bootstrap));
    if (pathname === '/fpl/bootstrap-static-slim' || pathname === '/fpl/bootstrap-static-slim/') {
      return route.fulfill(jsonResponse(bootstrap));
    }
    if (/^\/fpl\/event\/\d+\/live\/$/.test(pathname)) {
      return route.fulfill(jsonResponse(liveEvent37));
    }
    if (/^\/snapshot\/entry\/\d+\/?$/.test(pathname)) {
      return route.fulfill(jsonResponse(snapshotPayload));
    }
    if (/^\/fpl\/entry\/\d+\/event\/\d+\/picks\/$/.test(pathname)) {
      return route.fulfill(jsonResponse(entry1Picks));
    }
    if (/^\/fpl\/entry\/\d+\/history\/$/.test(pathname)) {
      return route.fulfill(jsonResponse(entry1History));
    }
    if (/^\/fpl\/entry\/\d+\/$/.test(pathname)) {
      return route.fulfill(jsonResponse(entry1));
    }
    if (/^\/fpl\/leagues-classic\/\d+\/standings\/$/.test(pathname)) {
      return route.fulfill(jsonResponse(league314));
    }
    if (pathname === '/fpl/rank-curve' || pathname === '/fpl/rank-curve/') {
      return route.fulfill(jsonResponse(rankCurvePayload));
    }
    if (pathname === '/fpl/fixtures/') return route.fulfill(jsonResponse('[]'));
    if (pathname.startsWith('/kits/')) return route.fulfill(kitPlaceholderResponse());
    if (pathname.startsWith('/cohorts/')) return route.fulfill({ status: 404, body: 'not found' });

    return rejectUnmockedCall(page, route);
  });
}
