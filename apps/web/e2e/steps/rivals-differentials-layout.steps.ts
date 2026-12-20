import type { Locator, Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { createBdd } from 'playwright-bdd';

import type { Box } from '../support/layout-overlap';
import { BORDER_TOLERANCE_PX, collisions, overlaps, textBoxes } from '../support/layout-overlap';

const { Given, When, Then } = createBdd();

const WORKER_URL = process.env['NEXT_PUBLIC_API_URL'] ?? 'http://localhost:8787';
const USER_ENTRY_ID = 12345;
const FIRST_RIVAL_ENTRY = 1000;
const RIVAL_COUNT = 20;
const SQUAD_SIZE = 15;

const SECTION_IDS = [
  'differentials-head',
  'differentials-yours',
  'differentials-theirs',
  'differentials-captaincy',
];

// Element ids follow the picks fixture in rivals.steps.ts: entry * 100 + slot.
function pickedElement(entry: number, slot: number) {
  const id = entry * 100 + slot;
  return {
    id,
    web_name: `Player ${id}`,
    first_name: 'Player',
    second_name: String(id),
    team: 1,
    element_type: slot <= 2 ? 1 : 3,
    now_cost: 50,
    total_points: 0,
    event_points: 0,
    selected_by_percent: '1.0',
  };
}

function pickedElements() {
  const entries = [
    USER_ENTRY_ID,
    ...Array.from({ length: RIVAL_COUNT }, (_, i) => FIRST_RIVAL_ENTRY + i),
  ];
  return entries.flatMap((entry) =>
    Array.from({ length: SQUAD_SIZE }, (_, i) => pickedElement(entry, i + 1))
  );
}

function panel(page: Page): Locator {
  return page.getByTestId('differentials-panel');
}

async function sectionBox(page: Page, id: string): Promise<Box> {
  const box = await panel(page).getByTestId(id).boundingBox();
  if (!box) throw new Error(`${id} has no layout box`);
  return box;
}

Given('the Worker returns bootstrap static data naming every picked player', async ({ page }) => {
  await page.route(`${WORKER_URL}/fpl/bootstrap-static-slim`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        events: [
          {
            id: 1,
            name: 'Gameweek 1',
            deadline_time: '2025-08-15T17:30:00Z',
            is_current: true,
            is_next: false,
            is_previous: false,
            average_entry_score: 52,
            highest_score: null,
            finished: false,
          },
        ],
        element_types: [],
        teams: [{ id: 1, name: 'Arsenal', short_name: 'ARS', code: 3 }],
        elements: pickedElements(),
      }),
    })
  );
});

When(
  'I open the rivals page for league {int} at {int} px wide',
  async ({ page }, leagueId: number, width: number) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/rivals/${leagueId}`);
    await expect(panel(page)).toBeVisible({ timeout: 15_000 });
  }
);

Then('the differentials panel shows both pick lists and the captaincy row', async ({ page }) => {
  for (const id of SECTION_IDS) {
    await expect(panel(page).getByTestId(id)).toBeVisible();
  }
  await expect(panel(page).getByTestId('differentials-yours')).toContainText('Player 1234501');
  await expect(panel(page).getByTestId('differentials-theirs')).toContainText(/Player 10\d{4}/);
});

Then('no two pieces of text in the differentials panel overlap', async ({ page }) => {
  const boxes = await textBoxes(panel(page));
  expect(boxes.length).toBeGreaterThan(4);
  expect(collisions(boxes)).toEqual([]);
});

Then('the differentials sections do not overlap one another', async ({ page }) => {
  const boxes = await Promise.all(SECTION_IDS.map((id) => sectionBox(page, id)));
  const collided: string[] = [];
  boxes.forEach((a, i) => {
    expect(a.height, `${SECTION_IDS[i]} has no height`).toBeGreaterThan(0);
    boxes.slice(i + 1).forEach((b, j) => {
      if (overlaps(a, b)) collided.push(`${SECTION_IDS[i]} overlaps ${SECTION_IDS[i + j + 1]}`);
    });
  });
  expect(collided).toEqual([]);
  // Each section holds its own content rather than letting it spill out.
  for (const id of SECTION_IDS) {
    const spill = await panel(page)
      .getByTestId(id)
      .evaluate((el) => el.scrollHeight - el.getBoundingClientRect().height);
    expect(spill, `${id} content spills out of its box`).toBeLessThanOrEqual(BORDER_TOLERANCE_PX);
  }
});

Then('the yours and theirs pick lists sit side by side', async ({ page }) => {
  const yours = await sectionBox(page, 'differentials-yours');
  const theirs = await sectionBox(page, 'differentials-theirs');
  expect(Math.abs(yours.y - theirs.y)).toBeLessThanOrEqual(BORDER_TOLERANCE_PX);
  expect(theirs.x).toBeGreaterThanOrEqual(yours.x + yours.width - BORDER_TOLERANCE_PX);
});
