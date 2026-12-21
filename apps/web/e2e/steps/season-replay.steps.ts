import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { createBdd } from 'playwright-bdd';

const { Given, When, Then } = createBdd();

const THEME_STORAGE_KEY = 'simplyfpl:theme';
const AA_NORMAL_TEXT = 4.5;

interface ReplayPageErrorBag {
  errors: Error[];
}

const REPLAY_PAGE_ERRORS = new WeakMap<Page, ReplayPageErrorBag>();

function trackReplayErrors(page: Page): ReplayPageErrorBag {
  const existing = REPLAY_PAGE_ERRORS.get(page);
  if (existing) return existing;
  const bag: ReplayPageErrorBag = { errors: [] };
  REPLAY_PAGE_ERRORS.set(page, bag);
  page.on('pageerror', (err) => {
    bag.errors.push(err);
  });
  return bag;
}

Given('the {string} theme is stored', async ({ page }, theme: string) => {
  await page.addInitScript(
    ([key, value]) => {
      window.localStorage.setItem(key, value);
    },
    [THEME_STORAGE_KEY, theme] as const
  );
});

When('I open the season-replay route', async ({ page }) => {
  trackReplayErrors(page);
  await page.goto('/replay', { waitUntil: 'domcontentloaded' });
});

Then('the replay controls are visible', async ({ page }) => {
  await expect(page.getByTestId('replay-controls')).toBeVisible({ timeout: 15_000 });
});

Then('no replay page error should have occurred', async ({ page }) => {
  const bag = REPLAY_PAGE_ERRORS.get(page);
  const messages = (bag?.errors ?? []).map((e) => `${e.name}: ${e.message}`);
  expect(messages, `Unexpected pageerror events:\n${messages.join('\n---\n')}`).toHaveLength(0);
});

Then("the live-rank dashboard renders the replay manager's team", async ({ page }) => {
  // The replay bundle drives the synthetic "Demo FC" entry. Surface a stable hook
  // the live-rank view always renders — the GW Points tile.
  await expect(page.getByText('GW Points').first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Total Points').first()).toBeVisible();
});

When('I press play at 60x on the replay controls', async ({ page }) => {
  await expect(page.getByTestId('replay-controls')).toBeVisible({ timeout: 30_000 });
  // Wait for the dashboard to mount so the bundle is ready
  await expect(page.getByText('GW Points').first()).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: '60x' }).click();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
});

Then('the replay clock advances past GW 1 within five seconds', async ({ page }) => {
  // At 60x with 60s GW duration the clock should reach GW3+ within ~5 s of
  // wall-clock playback. We assert a label change rather than the exact GW
  // value so we are not coupled to the clamp/snapping behaviour.
  const label = page.getByTestId('replay-progress-label');
  await expect(label).toContainText('GW1', { timeout: 5_000 });
  await expect(label).not.toContainText('GW1 ·', { timeout: 8_000 });
});

interface ControlContrast {
  label: string;
  ratio: number;
}

Then('every replay control label meets AA contrast on its fill', async ({ page }) => {
  const controls = page.getByTestId('replay-controls');
  await expect(controls.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
  // Each label is measured where its text is painted: the deepest element
  // holding the text, against the nearest ancestor with an opaque fill.
  // FilterButton animates its colours, so poll until the transition settles.
  const measure = (): Promise<ControlContrast[]> =>
    controls.evaluate((root) => {
      function parseRgb(value: string): [number, number, number, number] {
        const parts = value.match(/[\d.]+/g)?.map(Number) ?? [];
        return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0, parts[3] ?? 1];
      }
      function luminance([r, g, b]: [number, number, number, number]): number {
        const channel = (c: number) => {
          const s = c / 255;
          return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        };
        return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
      }
      function fillOf(el: Element | null): [number, number, number, number] {
        let node = el;
        while (node) {
          const bg = parseRgb(getComputedStyle(node).backgroundColor);
          if (bg[3] > 0.5) return bg;
          node = node.parentElement;
        }
        return [255, 255, 255, 1];
      }
      function textElement(el: Element): Element {
        let node = el;
        while (node.children.length === 1 && node.firstElementChild) {
          node = node.firstElementChild;
        }
        return node;
      }
      return [...root.querySelectorAll('button')].map((button) => {
        const fg = luminance(parseRgb(getComputedStyle(textElement(button)).color));
        const bg = luminance(fillOf(button));
        const ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
        return { label: button.textContent ?? '', ratio };
      });
    });
  const labels = (await measure()).map((m) => m.label);
  expect(labels).toEqual(expect.arrayContaining(['Pause', '60x']));
  await expect
    .poll(async () => (await measure()).filter((m) => m.ratio < AA_NORMAL_TEXT), {
      message: `Replay control labels below ${AA_NORMAL_TEXT}:1`,
      timeout: 3_000,
    })
    .toEqual([]);
});

Then('the Touchline team is visible', async ({ page }) => {
  await expect(page.getByTestId('touchline-team')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('touchline-pitch')).toBeVisible();
});

Then('the Touchline team is absent', async ({ page }) => {
  await expect(page.getByTestId('touchline-team')).toHaveCount(0);
});

When('I open a player on the Touchline pitch', async ({ page }) => {
  await page
    .getByTestId(/^touchline-player-/)
    .first()
    .click();
});

Then("I see that player's Touchline details", async ({ page }) => {
  await expect(page.getByTestId('touchline-detail')).toBeVisible();
  await expect(page.getByTestId(/^touchline-player-/).first()).toHaveAttribute(
    'aria-expanded',
    'true'
  );
});

const replaySquads = new WeakMap<Page, string[]>();

async function touchlineSquad(page: Page) {
  return page
    .getByTestId(/^touchline-player-/)
    .evaluateAll((buttons) => buttons.map((el) => el.getAttribute('data-testid') ?? '').sort());
}

When('I switch the Touchline team to the list', async ({ page }) => {
  replaySquads.set(page, await touchlineSquad(page));
  await page
    .getByTestId('touchline-team')
    .getByRole('button', { name: 'List', exact: true })
    .click();
});

Then('I see the same squad in the Touchline list', async ({ page }) => {
  await expect(page.getByTestId('touchline-list')).toBeVisible();
  expect(await touchlineSquad(page)).toEqual(replaySquads.get(page));
});
