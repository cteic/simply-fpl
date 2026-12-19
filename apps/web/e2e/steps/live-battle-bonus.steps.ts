import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Page, Route } from '@playwright/test';
import { expect } from '@playwright/test';
import { createBdd } from 'playwright-bdd';

const { Given, When, Then } = createBdd();

const WORKER_URL = process.env['NEXT_PUBLIC_API_URL'] ?? 'http://localhost:8787';
const STORAGE_KEY = 'simplyfpl:lastEntryId';
const ENTRY_ID = '9001';

const FIXTURES_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../fixtures/fpl');

interface PageErrorBag {
  errors: Error[];
}

const PAGE_ERRORS: WeakMap<Page, PageErrorBag> = new WeakMap();

function trackPageErrors(page: Page): PageErrorBag {
  const existing = PAGE_ERRORS.get(page);
  if (existing !== undefined) return existing;
  const bag: PageErrorBag = { errors: [] };
  PAGE_ERRORS.set(page, bag);
  page.on('pageerror', (err) => {
    bag.errors.push(err);
  });
  return bag;
}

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

// Element id -> team id, per page, applied to the bootstrap the routes serve.
const TEAM_OVERRIDES: WeakMap<Page, Map<number, number>> = new WeakMap();
// Fixtures added to the served list, per page.
const EXTRA_FIXTURES: WeakMap<Page, object[]> = new WeakMap();

function fixturesBody(page: Page, fixtures: string): string {
  const extra = EXTRA_FIXTURES.get(page) ?? [];
  if (extra.length === 0) return fixtures;
  return JSON.stringify([...JSON.parse(fixtures), ...extra]);
}

interface BootstrapShape {
  elements: { id: number; team: number }[];
}

function withTeamOverrides<T extends BootstrapShape>(page: Page, bootstrap: T): T {
  const overrides = TEAM_OVERRIDES.get(page);
  if (!overrides || overrides.size === 0) return bootstrap;
  return {
    ...bootstrap,
    elements: bootstrap.elements.map((el) => {
      const team = overrides.get(el.id);
      return team === undefined ? el : { ...el, team };
    }),
  };
}

async function installWorkerRoutes(page: Page): Promise<void> {
  // GW37 average is 0 in the shared bootstrap; give it a real value so the
  // pre/post-subs rank estimate produces a meaningful, switchable number.
  const bootstrap = JSON.parse(readFixture('bootstrap-static.json'));
  for (const event of bootstrap.events) {
    if (event.id === 37) event.average_entry_score = 50;
  }
  const live = readFixture('event-37-live-battle.json');
  const fixtures = readFixture('fixtures-37-battle.json');
  const entry = readFixture('entry-9001.json');
  const picks = readFixture('entry-9001-event-37-picks.json');

  // Built per request so a scenario can move a player to another club after
  // the Background has installed these routes.
  const bootstrapBody = () => JSON.stringify(withTeamOverrides(page, bootstrap));
  const snapshot = () =>
    JSON.stringify({
      bootstrap: withTeamOverrides(page, bootstrap),
      entry: JSON.parse(entry),
      picks: JSON.parse(picks),
      gw: 37,
    });

  await page.route(`${WORKER_URL}/**`, (route: Route) => {
    const url = new URL(route.request().url());
    const pathname = url.pathname;

    if (pathname === `/snapshot/entry/${ENTRY_ID}`) return route.fulfill(jsonResponse(snapshot()));
    if (pathname === '/fpl/bootstrap-static-slim')
      return route.fulfill(jsonResponse(bootstrapBody()));
    if (/^\/fpl\/event\/\d+\/live\/$/.test(pathname)) return route.fulfill(jsonResponse(live));
    if (pathname.startsWith('/fpl/fixtures-slim')) {
      return route.fulfill(jsonResponse(fixturesBody(page, fixtures)));
    }
    if (pathname === `/fpl/entry/${ENTRY_ID}/`) return route.fulfill(jsonResponse(entry));
    if (pathname === `/fpl/entry/${ENTRY_ID}/event/37/picks/`)
      return route.fulfill(jsonResponse(picks));
    if (pathname.startsWith('/fpl/')) return route.fulfill(notFoundResponse());
    if (pathname.startsWith('/snapshot/')) return route.fulfill(notFoundResponse());

    return route.continue();
  });
}

async function seedStorage(page: Page): Promise<void> {
  await page.addInitScript(
    ({ key, value }: { key: string; value: string }) => {
      try {
        window.localStorage.setItem(key, value);
      } catch {
        // ignore storage errors in test contexts
      }
    },
    { key: STORAGE_KEY, value: ENTRY_ID }
  );
}

async function settle(page: Page): Promise<void> {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => undefined);
  await expect(page.getByText('Live Battle').first()).toBeVisible({ timeout: 15_000 });
}

Given('the Worker returns deterministic live-battle fixtures', async ({ page }) => {
  trackPageErrors(page);
  await page.clock.setFixedTime(new Date('2026-05-22T12:00:00Z'));
  await installWorkerRoutes(page);
  await seedStorage(page);
});

// Robertson starts on 0 minutes for Liverpool, whose match is in progress in
// these fixtures, so the post-subs view swaps him out. Chelsea's match is
// over, which swaps him out too. Moving him to a club whose match has not
// kicked off keeps him in. Liverpool's match stays live for the battle.
const ROBERTSON_ID = 15;
const CHELSEA_TEAM_ID = 6;
const LATE_HOME_TEAM_ID = 7;
const LATE_AWAY_TEAM_ID = 8;

Given("Robertson's club have finished their match without him", ({ page }) => {
  TEAM_OVERRIDES.set(page, new Map([[ROBERTSON_ID, CHELSEA_TEAM_ID]]));
});

Given("Robertson's club have not kicked off yet", ({ page }) => {
  TEAM_OVERRIDES.set(page, new Map([[ROBERTSON_ID, LATE_HOME_TEAM_ID]]));
  EXTRA_FIXTURES.set(page, [
    {
      id: 104,
      event: 37,
      team_h: LATE_HOME_TEAM_ID,
      team_a: LATE_AWAY_TEAM_ID,
      started: false,
      finished: false,
      finished_provisional: false,
      kickoff_time: '2026-05-22T16:30:00Z',
      team_h_score: null,
      team_a_score: null,
      team_h_difficulty: 3,
      team_a_difficulty: 3,
    },
  ]);
});

When('I visit the live-battle dashboard', async ({ page }) => {
  await settle(page);
});

When('I visit the live-battle dashboard on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await settle(page);
});

Then('no live-battle page error should have occurred', async ({ page }) => {
  const bag = PAGE_ERRORS.get(page);
  const messages = (bag?.errors ?? []).map((e) => `${e.name}: ${e.message}\n${e.stack ?? ''}`);
  expect(messages, `Unexpected pageerror events:\n${messages.join('\n---\n')}`).toHaveLength(0);
});

Then('the Live Battle panel shows the PTS column header', async ({ page }) => {
  await expect(page.getByText('Gains', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Losses', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Pts', { exact: true }).first()).toBeVisible();
});

Then('the Live Battle panel shows a per-column Total and an overall Net', async ({ page }) => {
  await expect(page.getByText('Total', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Net vs field', { exact: true }).first()).toBeVisible();
});

Then('the autosubs toggle is visible', async ({ page }) => {
  const toggle = page.getByLabel('Autosubs toggle');
  await expect(toggle).toBeVisible();
  await expect(toggle.getByText('Pre', { exact: true })).toBeVisible();
  await expect(toggle.getByText('Post', { exact: true })).toBeVisible();
});

function gwPointsValue(page: Page) {
  // The GW Points stat tile renders its label then its monospace value.
  return page
    .locator('div', { has: page.getByText('GW Points', { exact: true }) })
    .last()
    .innerText();
}

Then('the autosubs toggle is not shown', async ({ page }) => {
  await expect(page.getByText('GW Points', { exact: true }).first()).toBeVisible();
  await expect(page.getByLabel('Autosubs toggle')).toHaveCount(0);
});

Then('switching to Post subs changes the displayed GW points', async ({ page }) => {
  const before = await gwPointsValue(page);
  await page.getByLabel('Autosubs toggle').getByText('Post', { exact: true }).click();
  await expect.poll(async () => gwPointsValue(page), { timeout: 5_000 }).not.toBe(before);
});

Then('the provisional bonus note is visible', async ({ page }) => {
  await expect(page.getByLabel('Provisional bonus note')).toBeVisible();
});

Then('the Live Battle gains and losses columns do not overlap', async ({ page }) => {
  const gains = page.getByText('Gains', { exact: true }).first();
  const losses = page.getByText('Losses', { exact: true }).first();
  await expect(gains).toBeVisible();
  await expect(losses).toBeVisible();
  const gainsBox = await gains.boundingBox();
  const lossesBox = await losses.boundingBox();
  expect(gainsBox, 'gains column header has no box').not.toBeNull();
  expect(lossesBox, 'losses column header has no box').not.toBeNull();
  if (gainsBox && lossesBox) {
    // Stacked on a phone: the Losses header starts below the Gains header.
    expect(
      lossesBox.y,
      `losses header y=${lossesBox.y} should sit below gains header y=${gainsBox.y}`
    ).toBeGreaterThan(gainsBox.y + gainsBox.height - 1);
  }
});
