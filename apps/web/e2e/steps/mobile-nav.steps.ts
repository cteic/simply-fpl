import { expect } from '@playwright/test';
import { createBdd } from 'playwright-bdd';

const { When, Then } = createBdd();

const PORTRAIT = { width: 390, height: 844 };
const LANDSCAPE = { width: 844, height: 390 };

When('I visit the home page on a phone in portrait', async ({ page }) => {
  await page.setViewportSize(PORTRAIT);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => undefined);
});

When('I visit the home page on a phone in landscape', async ({ page }) => {
  await page.setViewportSize(LANDSCAPE);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => undefined);
});

Then('the live rank pill shows the rank', async ({ page }) => {
  await expect(page.getByTestId('live-status-pill')).toBeVisible();
  await expect(page.getByTestId('live-status-pill-rank')).toBeVisible();
});

Then('the matchday dock links to team, leagues, captain and Frank', async ({ page }) => {
  const dock = page.getByTestId('touchline-dock');
  await expect(dock).toBeVisible();
  for (const href of ['/', '/leagues', '/#captain-what-if', '/frank']) {
    await expect(dock.locator('a[href="' + href + '"]')).toBeVisible();
  }
});
When('I choose Quiet from the header theme picker', async ({ page }) => {
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('radio', { name: 'Quiet' }).click();
  await expect(page.getByTestId('touchline-dock')).toHaveCount(0);
});
Then('my choice replaces Touchline even after reloading', async ({ page }) => {
  await page.reload();
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await expect(page.getByRole('radio', { name: 'Quiet' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('touchline-dock')).toHaveCount(0);
});

Then('the footer links wrap inside the screen', async ({ page }) => {
  const links = page.locator('footer nav a');
  const viewport = page.viewportSize();
  expect(viewport, 'expected a viewport size').not.toBeNull();
  const count = await links.count();
  expect(count).toBeGreaterThan(3);
  const tops = new Set<number>();
  for (let index = 0; index < count; index += 1) {
    const link = links.nth(index);
    await expect(link).toBeVisible();
    const box = await link.boundingBox();
    expect(box, 'expected footer link ' + index + ' to have a box').not.toBeNull();
    if (box && viewport) {
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
      tops.add(Math.round(box.y));
    }
  }
  expect(tops.size, 'expected the links to wrap onto more than one line').toBeGreaterThan(1);
});

Then('the page is no wider than the screen', async ({ page }) => {
  const widths = await page.evaluate(() => ({
    page: document.documentElement.scrollWidth,
    screen: document.documentElement.clientWidth,
  }));
  expect(widths.page).toBeLessThanOrEqual(widths.screen);
});
