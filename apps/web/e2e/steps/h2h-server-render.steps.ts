import { expect } from '@playwright/test';
import { createBdd } from 'playwright-bdd';

const { When, Then } = createBdd();

const INVALID_MESSAGE = 'The URL needs two different positive integer team IDs';

When('I visit the bare head-to-head page', async ({ page }) => {
  await page.goto('/h2h', { waitUntil: 'domcontentloaded' });
});

Then('I see that the URL needs two team IDs', async ({ page }) => {
  await expect(page.getByText(INVALID_MESSAGE, { exact: false }).first()).toBeVisible({
    timeout: 10_000,
  });
});

When('I visit the head-to-head page for two managers', async ({ page }) => {
  await page.goto('/h2h/1/2', { waitUntil: 'domcontentloaded' });
});

Then('I never see the invalid-URL message', async ({ page }) => {
  // Checked right after the HTML is parsed and again once the page settles, so
  // a message that only flashes before hydration still fails the scenario.
  const message = page.getByText(INVALID_MESSAGE, { exact: false });
  await expect(message).toBeHidden();
  await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => undefined);
  await expect(message).toBeHidden();
});
