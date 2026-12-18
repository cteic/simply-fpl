import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';
import { createBdd } from 'playwright-bdd';

const { Given, When, Then } = createBdd();

const WORKER_URL = process.env['NEXT_PUBLIC_API_URL'] ?? 'http://localhost:8787';
const FIXTURES_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../fixtures/fpl');

// Bootstrap element ids in the deterministic fixture.
const WATKINS_ID = 13;
const SALAH_ID = 6;
const AVL_TEAM_ID = 2;
const LIV_TEAM_ID = 12;

interface PicksFixture {
  picks: { element: number }[];
}

function isPicksFixture(value: unknown): value is PicksFixture {
  return (
    typeof value === 'object' && value !== null && 'picks' in value && Array.isArray(value.picks)
  );
}

// Threats are players the manager does not own, so the saved team has to leave
// some popular players out for the list to have anything in it.
Given('my saved team owns neither Watkins nor M.Salah', async ({ page }) => {
  const parsed: unknown = JSON.parse(
    readFileSync(resolve(FIXTURES_DIR, 'entry-1-event-37-picks.json'), 'utf8')
  );
  if (!isPicksFixture(parsed)) throw new Error('entry-1 picks fixture has no picks');
  const picks = parsed.picks.filter((p) => p.element !== WATKINS_ID && p.element !== SALAH_ID);
  const body = JSON.stringify({ ...parsed, picks });
  await page.route(`${WORKER_URL}/fpl/entry/1/event/37/picks/`, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body })
  );
});

// The clock is frozen at 2026-05-22T12:00Z by the deterministic fixtures step.
Given(
  'Aston Villa have finished their gameweek 37 match while Liverpool are still playing',
  async ({ page }) => {
    const fixtures = [
      {
        id: 201,
        event: 37,
        started: true,
        finished: true,
        finished_provisional: true,
        kickoff_time: '2026-05-21T14:00:00Z',
        team_h: AVL_TEAM_ID,
        team_a: 3,
        team_h_score: 1,
        team_a_score: 0,
        team_h_difficulty: 3,
        team_a_difficulty: 3,
      },
      {
        id: 202,
        event: 37,
        started: true,
        finished: false,
        finished_provisional: false,
        kickoff_time: '2026-05-22T11:30:00Z',
        team_h: LIV_TEAM_ID,
        team_a: 4,
        team_h_score: 0,
        team_a_score: 0,
        team_h_difficulty: 3,
        team_a_difficulty: 3,
      },
    ];
    await page.route(`${WORKER_URL}/fpl/fixtures-slim**`, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(fixtures),
      })
    );
  }
);

When('I visit the home page with the unified flag override', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => undefined);
});

Then('the unified dashboard contains all three sections', async ({ page }) => {
  await expect(page.getByTestId('home-unified-dashboard')).toBeVisible();
  for (const testid of ['home-unified-live-rank', 'home-unified-threats', 'home-unified-rivals']) {
    await expect(page.getByTestId(testid)).toBeVisible();
  }
});

When('I filter threats by {string}', async ({ page }, label: string) => {
  const section = page.getByTestId('home-unified-threats');
  await section.getByRole('button', { name: label, exact: true }).click();
});

Then('the threats section shows {string}', async ({ page }, name: string) => {
  const section = page.getByTestId('home-unified-threats');
  await expect(section.getByText(name, { exact: true })).toBeVisible();
});

Then('the threats section hides {string}', async ({ page }, name: string) => {
  const section = page.getByTestId('home-unified-threats');
  await expect(section.getByText(name, { exact: true })).toHaveCount(0);
});
