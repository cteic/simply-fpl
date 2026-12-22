import { expect } from '@playwright/test';
import { createBdd } from 'playwright-bdd';

const { When, Then } = createBdd();

Then('the Touchline captain and score reflect the saved XI', async ({ page }) => {
  const team = page.getByTestId('touchline-team');
  await expect(team.getByTestId('touchline-player-1')).toHaveAccessibleName(/your captain, 8 Pts/i);
  await expect(team.getByTestId('touchline-score').getByText('38', { exact: true })).toBeVisible();
  await expect(team.getByText('AI gaffer', { exact: true })).toBeVisible();
});

Then('the gameweek score and captain are in the first screen', async ({ page }) => {
  const team = page.getByTestId('touchline-team');
  await expect(team.getByTestId('touchline-score')).toBeInViewport({ ratio: 1 });
  await expect(team.getByTestId('touchline-player-1')).toBeInViewport({ ratio: 1 });
});

Then('I see the Touchline league gap to Mike United', async ({ page }) => {
  const league = page.getByTestId('touchline-league');
  const rival = league.getByRole('button').filter({ hasText: 'Mike United' });
  await expect(rival.getByText('+26', { exact: true })).toBeVisible();
  await expect(league.getByText('AI gaffer', { exact: true })).toBeVisible();
  await expect(league.getByText("Karen's XI", { exact: true })).toBeVisible();
});

When('I tap the Touchline captain shortcut', async ({ page }) => {
  await page
    .getByTestId('touchline-dock')
    .getByRole('link', { name: 'What if?', exact: true })
    .click();
});

When('I choose the Touchline head-to-head tab', async ({ page }) => {
  await page
    .getByTestId('touchline-league')
    .getByRole('button', { name: 'Head to Head', exact: true })
    .click();
});

Then('the table compares just my team and Mike United', async ({ page }) => {
  const league = page.getByTestId('touchline-league');
  await expect(league.getByText('FPL Test FC', { exact: true })).toBeVisible();
  await expect(league.getByText('Mike L.', { exact: true })).toBeVisible();
  await expect(league.getByText("Karen's XI", { exact: true })).toHaveCount(0);
  await expect(league.getByText("Steve's Squad", { exact: true })).toHaveCount(0);
});
