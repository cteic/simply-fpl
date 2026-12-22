import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Page, Route } from '@playwright/test';
import { expect } from '@playwright/test';
import { createBdd } from 'playwright-bdd';

const { Given, When, Then } = createBdd();

const WORKER_URL = process.env['NEXT_PUBLIC_API_URL'] ?? 'http://localhost:8787';
const WORKER_WS_URL = WORKER_URL.replace(/^http/, 'ws');
const STORAGE_KEY = 'simplyfpl:lastEntryId';
const SAVED_ENTRY_ID = '1';

const FIXTURES_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../fixtures/fpl');

interface HeldLiveData {
  wsSend: (() => void) | null;
  pendingHttp: (() => void)[];
  released: boolean;
}

const HELD: WeakMap<Page, HeldLiveData> = new WeakMap();

function readFixture(name: string): string {
  return readFileSync(resolve(FIXTURES_DIR, name), 'utf8');
}

function jsonResponse(body: string) {
  return { status: 200, contentType: 'application/json', body } as const;
}

function notFoundResponse() {
  return {
    status: 404,
    contentType: 'application/json',
    body: JSON.stringify({ error: 'not found' }),
  } as const;
}

async function installDelayedWorker(page: Page): Promise<void> {
  const bootstrap = readFixture('bootstrap-static.json');
  const liveEvent37 = readFixture('event-37-live.json');
  const entry1 = readFixture('entry-1.json');
  const entry1Picks = readFixture('entry-1-event-37-picks.json');
  const entry1History = readFixture('entry-1-history.json');
  const league314 = readFixture('leagues-classic-314.json');

  const snapshotPayload = JSON.stringify({
    bootstrap: JSON.parse(bootstrap),
    entry: JSON.parse(entry1),
    picks: JSON.parse(entry1Picks),
    gw: 37,
  });

  const liveSnapshotMessage = JSON.stringify({
    type: 'snapshot',
    ts: Date.now(),
    data: JSON.parse(liveEvent37),
    gw: 37,
  });

  // Live data is held back until the scenario releases it, so the loading
  // state can be asserted and snapshotted without racing a timer.
  const held: HeldLiveData = { wsSend: null, pendingHttp: [], released: false };
  HELD.set(page, held);

  await page.routeWebSocket(`${WORKER_WS_URL}/live/ws*`, (ws) => {
    held.wsSend = () => {
      ws.send(liveSnapshotMessage);
    };
  });

  await page.route(`${WORKER_URL}/**`, (route: Route) => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname === '/fpl/bootstrap-static-slim') return route.fulfill(jsonResponse(bootstrap));
    if (/^\/snapshot\/entry\/\d+\/?$/.test(pathname)) {
      return route.fulfill(jsonResponse(snapshotPayload));
    }
    if (/^\/fpl\/event\/\d+\/live\/$/.test(pathname)) {
      const fulfill = () => route.fulfill(jsonResponse(liveEvent37));
      if (held.released) return fulfill();
      held.pendingHttp.push(() => {
        void fulfill();
      });
      return;
    }
    if (pathname === '/fpl/entry/1/') return route.fulfill(jsonResponse(entry1));
    if (pathname === '/fpl/entry/1/event/37/picks/')
      return route.fulfill(jsonResponse(entry1Picks));
    if (pathname === '/fpl/entry/1/history/') return route.fulfill(jsonResponse(entry1History));
    if (/^\/fpl\/leagues\/\d+\/summary$/.test(pathname)) {
      return route.fulfill(jsonResponse(league314));
    }
    if (pathname === '/fpl/fixtures-slim') return route.fulfill(jsonResponse('[]'));
    if (pathname.startsWith('/fpl/')) return route.fulfill(notFoundResponse());
    return route.continue();
  });
}

async function seedStorage(page: Page, entryId: string): Promise<void> {
  await page.addInitScript(
    ({ key, value }: { key: string; value: string }) => {
      try {
        window.localStorage.setItem(key, value);
      } catch {
        // ignore
      }
    },
    { key: STORAGE_KEY, value: entryId }
  );
}

function pillRank(page: Page) {
  return page.getByTestId('live-status-pill-rank');
}

function heroRank(page: Page) {
  return page.getByText('est. live rank', { exact: false }).first().locator('..').locator('..');
}

Given(
  'the Worker returns deterministic FPL fixtures with the live snapshot held back',
  async ({ page }) => {
    await installDelayedWorker(page);
  }
);

Given('a team id is saved in storage for the live rank loading scenario', async ({ page }) => {
  await seedStorage(page, SAVED_ENTRY_ID);
});

When('I visit the home page for the live rank loading scenario', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
});

// The pill leaves its rank segment out until there is a live figure, so a
// pre-gameweek rank can never sit in the header while the scoreboard waits.
Then('the header rank pill and the main scoreboard both show the placeholder', async ({ page }) => {
  await expect(page.getByTestId('live-status-pill')).toBeVisible();
  await expect(heroRank(page)).toContainText('—');
  await expect(pillRank(page)).toHaveCount(0);
});

Then('the loading state matches the snapshot {string}', async ({ page }, name: string) => {
  await page.evaluate(() => document.fonts.ready).catch(() => undefined);
  await expect(page).toHaveScreenshot(`${name}.png`, {
    fullPage: true,
    animations: 'disabled',
    maxDiffPixelRatio: 0.05,
  });
});

When('the live snapshot arrives', async ({ page }) => {
  const held = HELD.get(page);
  if (held) {
    held.released = true;
    for (const fulfill of held.pendingHttp.splice(0)) fulfill();
    held.wsSend?.();
  }
  await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => undefined);
});

Then('the header rank pill and the main scoreboard show the same live rank', async ({ page }) => {
  await expect(pillRank(page)).toHaveText(/^[\d,]+$/, { timeout: 5000 });
  const pillText = (await pillRank(page).innerText()).trim();
  await expect(heroRank(page)).toContainText(pillText);
});

Then('the resolved state matches the snapshot {string}', async ({ page }, name: string) => {
  // The pitch and the rivals card fill in after the rank does, and each
  // changes the page height. Wait for both to settle.
  await expect(page.getByText('Saka').first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('Loading rival picks…')).toHaveCount(0, { timeout: 20_000 });
  await page.evaluate(() => document.fonts.ready).catch(() => undefined);
  await expect(page).toHaveScreenshot(`${name}.png`, {
    fullPage: true,
    animations: 'disabled',
    maxDiffPixelRatio: 0.05,
  });
});
