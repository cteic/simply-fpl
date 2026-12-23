import { expect, type Page } from '@playwright/test';
import { createBdd } from 'playwright-bdd';

const { Given, When, Then } = createBdd();

const imageRequests = new WeakMap<Page, string[]>();

const LANDING_PHOTOGRAPH = /\/touchline\/(frank-touchline(-640)?|frank-tuesday-640|goal-640)\.webp/;
const HERO_PHOTOGRAPH = /\/touchline\/frank-touchline(-640)?\.webp/;

function recorded(page: Page): string[] {
  return imageRequests.get(page) ?? [];
}

Given("the page's image requests are recorded", async ({ page }) => {
  const urls: string[] = [];
  imageRequests.set(page, urls);
  page.on('request', (request) => {
    if (request.resourceType() === 'image') urls.push(request.url());
  });
});

Then('the page head starts the dashboard data requests', async ({ page }) => {
  const preloads = page.locator('head link[rel="preload"][as="fetch"]');
  await expect(preloads).toHaveCount(5);
  const hrefs = await preloads.evaluateAll((links) => links.map((l) => l.getAttribute('href')));
  expect(hrefs.some((href) => /\/snapshot\/entry\/\d+$/.test(href ?? ''))).toBe(true);
  expect(hrefs.some((href) => (href ?? '').endsWith('/fpl/bootstrap-static-slim'))).toBe(true);
  await expect(page.locator('head link[rel="preload"][as="image"]')).toHaveCount(0);
});

Then('the loading shell replaced the landing hero in the server HTML', async ({ page }) => {
  await expect(page.locator('html')).toHaveAttribute('data-saved-entry', '');
  await expect(page.getByTestId('home-unified-hero')).toBeHidden();
});

Then('no landing photograph was requested', async ({ page }) => {
  expect(recorded(page).filter((url) => LANDING_PHOTOGRAPH.test(url))).toEqual([]);
});

Then('the page head preloads only the hero photograph', async ({ page }) => {
  await expect(page.locator('head link[rel="preload"][as="fetch"]')).toHaveCount(0);
  await expect(page.locator('head link[rel="preload"][as="image"][imagesrcset]')).toHaveCount(1);
});

Then('the hero photograph was requested', async ({ page }) => {
  await expect.poll(() => recorded(page).some((url) => HERO_PHOTOGRAPH.test(url))).toBe(true);
});

Given("the app's JavaScript never arrives", async ({ page }) => {
  await page.route('**/_next/static/chunks/**', () => undefined);
});

When('I open the home page without waiting for it to settle', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/', { waitUntil: 'commit' });
});

Then('the loading shell is on screen and the landing hero is not', async ({ page }) => {
  await expect(page.locator('[data-saved-entry-shell]')).toBeVisible();
  await expect(page.getByTestId('home-unified-hero')).toBeHidden();
});

Then('the landing hero is on screen and the loading shell is not', async ({ page }) => {
  await expect(page.getByTestId('home-unified-hero')).toBeVisible();
  await expect(page.locator('[data-saved-entry-shell]')).toBeHidden();
});
