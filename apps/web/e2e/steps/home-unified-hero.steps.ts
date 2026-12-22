import { expect } from '@playwright/test';
import { createBdd } from 'playwright-bdd';

const { When, Then } = createBdd();

Then('the marketing hero is visible', async ({ page }) => {
  await expect(page.getByTestId('home-unified-hero')).toBeVisible();
});

Then('the marketing hero shows the three value props', async ({ page }) => {
  for (const title of [
    'He scores. You move.',
    'Should’ve picked Marlow?',
    'The case for Okafor.',
  ]) {
    await expect(page.getByText(title, { exact: true })).toBeVisible();
  }
});

When('I enter team id {string} in the hero and submit', async ({ page }, id: string) => {
  const hero = page.getByTestId('home-unified-hero');
  const input = hero.locator('input').first();
  await input.fill(id);
  await input.press('Enter');
  await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => undefined);
});

Then('the matchday demo updates the score and table without saving a team', async ({ page }) => {
  const goal = page.getByTestId('touchline-goal');
  await expect(goal.getByText('442,800')).toBeVisible();
  await goal.getByRole('button', { name: /After the goal/ }).click();
  await expect(goal.getByText('412,300')).toBeVisible();
  await expect(goal.getByText('2nd', { exact: true })).toBeVisible();
  await expect(goal.getByText('1,096', { exact: true })).toBeVisible();
  const swap = page.getByTestId('touchline-captains');
  await swap.getByRole('button', { name: 'Marlow' }).click();
  await expect(swap.getByText('389,700')).toBeVisible();
  await expect(goal.getByText('412,300')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('home-unified-hero')).toBeVisible();
});
