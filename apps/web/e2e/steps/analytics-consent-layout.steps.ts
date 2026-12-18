import type { Locator, Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { createBdd } from 'playwright-bdd';

import { BORDER_TOLERANCE_PX, collisions, overlaps, textBoxes } from '../support/layout-overlap';

const { When, Then } = createBdd();

const BUTTON_NAMES = ['Decline', 'Accept'];

function banner(page: Page): Locator {
  return page.getByRole('dialog', { name: 'Analytics consent' });
}

function bannerBody(page: Page): Locator {
  return banner(page).getByTestId('analytics-consent-body');
}

When('I open the home page at {int} px wide', async ({ page }, width: number) => {
  await page.setViewportSize({ width, height: 844 });
  await page.goto('/');
  await expect(banner(page)).toBeVisible({ timeout: 15_000 });
});

Then('the consent banner shows its text and both buttons', async ({ page }) => {
  await expect(bannerBody(page)).toBeVisible();
  await expect(bannerBody(page)).toContainText('Anonymous usage stats');
  for (const name of BUTTON_NAMES) {
    await expect(banner(page).getByRole('button', { name, exact: true })).toBeVisible();
  }
});

Then('no two pieces of text in the consent banner overlap', async ({ page }) => {
  const boxes = await textBoxes(banner(page));
  expect(boxes.length).toBeGreaterThanOrEqual(4);
  expect(collisions(boxes)).toEqual([]);
});

Then('neither consent button covers the banner text', async ({ page }) => {
  const lines = await textBoxes(bannerBody(page));
  expect(lines.length).toBeGreaterThan(0);
  const covered: string[] = [];
  for (const name of BUTTON_NAMES) {
    const button = await banner(page).getByRole('button', { name, exact: true }).boundingBox();
    if (!button) throw new Error(`${name} has no layout box`);
    for (const line of lines) {
      if (overlaps(button, line)) covered.push(`${name} covers "${line.text}"`);
    }
  }
  expect(covered).toEqual([]);
});

Then('the consent banner text has room for every line', async ({ page }) => {
  const body = bannerBody(page);
  const height = await body.evaluate((el) => el.getBoundingClientRect().height);
  expect(height, 'the banner text box has no height').toBeGreaterThan(0);
  const spill = await body.evaluate((el) => el.scrollHeight - el.getBoundingClientRect().height);
  expect(spill, 'the banner text spills out of its box').toBeLessThanOrEqual(BORDER_TOLERANCE_PX);
});
