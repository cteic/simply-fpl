import { expect } from '@playwright/test';
import { createBdd } from 'playwright-bdd';

const { Given, When, Then } = createBdd();

const WORKER_URL = process.env['NEXT_PUBLIC_API_URL'] ?? 'http://localhost:8787';
const WORKER_ORIGIN = new URL(WORKER_URL).origin;
const ENTRY_ID = 12345;
const SELECTOR = {
  CaptainAction: 'captain-what-if',
  Result: 'what-if-result',
} as const;

const BOOTSTRAP_WITH_HAALAND = {
  events: [
    {
      id: 1,
      name: 'Gameweek 1',
      deadline_time: '2025-08-15T17:30:00Z',
      is_current: true,
      is_next: false,
      is_previous: false,
      average_entry_score: 30,
      highest_score: null,
      finished: false,
    },
  ],
  element_types: [
    {
      id: 1,
      plural_name: 'Goalkeepers',
      plural_name_short: 'GKP',
      singular_name: 'Goalkeeper',
      singular_name_short: 'GKP',
    },
    {
      id: 2,
      plural_name: 'Defenders',
      plural_name_short: 'DEF',
      singular_name: 'Defender',
      singular_name_short: 'DEF',
    },
    {
      id: 3,
      plural_name: 'Midfielders',
      plural_name_short: 'MID',
      singular_name: 'Midfielder',
      singular_name_short: 'MID',
    },
    {
      id: 4,
      plural_name: 'Forwards',
      plural_name_short: 'FWD',
      singular_name: 'Forward',
      singular_name_short: 'FWD',
    },
  ],
  teams: [{ id: 1, name: 'Liverpool', short_name: 'LIV', code: 14 }],
  elements: [
    {
      id: 1,
      web_name: 'Salah',
      first_name: 'Mohamed',
      second_name: 'Salah',
      team: 1,
      element_type: 3,
      now_cost: 135,
      total_points: 4,
      event_points: 4,
      selected_by_percent: '45.0',
      transfers_in_event: 0,
      transfers_out_event: 0,
      chance_of_playing_next_round: null,
      news: '',
    },
    {
      id: 2,
      web_name: 'Haaland',
      first_name: 'Erling',
      second_name: 'Haaland',
      team: 1,
      element_type: 4,
      now_cost: 150,
      total_points: 12,
      event_points: 12,
      selected_by_percent: '60.0',
      transfers_in_event: 0,
      transfers_out_event: 0,
      chance_of_playing_next_round: null,
      news: '',
    },
    ...Array.from({ length: 9 }, (_, i) => ({
      id: i + 3,
      web_name: `Player${i + 3}`,
      first_name: 'Player',
      second_name: `${i + 3}`,
      team: 1,
      element_type: [1, 2, 2, 2, 2, 2, 3, 3, 4][i],
      now_cost: 50,
      total_points: 2,
      event_points: 2,
      selected_by_percent: '5.0',
      transfers_in_event: 0,
      transfers_out_event: 0,
      chance_of_playing_next_round: null,
      news: '',
    })),
  ],
};

const LIVE_WITH_SALAH_CAPTAIN = {
  elements: [
    {
      id: 1,
      stats: {
        minutes: 90,
        goals_scored: 0,
        assists: 0,
        clean_sheets: 0,
        goals_conceded: 0,
        yellow_cards: 0,
        red_cards: 0,
        saves: 0,
        bonus: 0,
        bps: 0,
        total_points: 4,
      },
      explain: [],
    },
    {
      id: 2,
      stats: {
        minutes: 90,
        goals_scored: 1,
        assists: 0,
        clean_sheets: 0,
        goals_conceded: 0,
        yellow_cards: 0,
        red_cards: 0,
        saves: 0,
        bonus: 0,
        bps: 0,
        total_points: 12,
      },
      explain: [],
    },
    ...Array.from({ length: 9 }, (_, i) => ({
      id: i + 3,
      stats: {
        minutes: 90,
        goals_scored: 0,
        assists: 0,
        clean_sheets: 0,
        goals_conceded: 0,
        yellow_cards: 0,
        red_cards: 0,
        saves: 0,
        bonus: 0,
        bps: 0,
        total_points: 2,
      },
      explain: [],
    })),
  ],
};

const ENTRY_SNAPSHOT = {
  bootstrap: BOOTSTRAP_WITH_HAALAND,
  entry: {
    id: ENTRY_ID,
    player_first_name: 'Test',
    player_last_name: 'Manager',
    name: 'Test FC',
    leagues: { classic: [], h2h: [] },
    summary_overall_rank: 100000,
    summary_overall_points: 800,
    summary_event_rank: null,
    summary_event_points: 28,
  },
  picks: {
    active_chip: null,
    automatic_subs: [],
    entry_history: {
      event: 1,
      points: 28,
      total_points: 800,
      rank: 100000,
      rank_sort: 100000,
      overall_rank: 100000,
      event_transfers: 0,
      event_transfers_cost: 0,
      points_on_bench: 0,
    },
    picks: [
      { element: 1, position: 1, multiplier: 2, is_captain: true, is_vice_captain: false },
      { element: 2, position: 2, multiplier: 1, is_captain: false, is_vice_captain: true },
      ...Array.from({ length: 9 }, (_, i) => ({
        element: i + 3,
        position: i + 3,
        multiplier: 1,
        is_captain: false,
        is_vice_captain: false,
      })),
      ...Array.from({ length: 4 }, (_, i) => ({
        element: i + 12,
        position: i + 12,
        multiplier: 0,
        is_captain: false,
        is_vice_captain: false,
      })),
    ],
  },
  gw: 1,
  picksAvailable: true,
};

Given(
  'a saved test manager has Salah as captain and Haaland in the XI',
  async ({ page, baseURL }) => {
    if (!baseURL) throw new Error('What-If tests require a local web base URL');
    const appOrigin = new URL(baseURL).origin;
    // Freeze the wall clock in the fixture gameweek without stopping browser timers.
    await page.clock.setFixedTime(new Date('2025-08-16T12:00:00Z'));
    await page.addInitScript((entryId) => {
      window.localStorage.setItem('simplyfpl:lastEntryId', String(entryId));
    }, ENTRY_ID);
    const responses = new Map<string, object>([
      ['/fpl/bootstrap-static-slim', BOOTSTRAP_WITH_HAALAND],
      [`/snapshot/entry/${ENTRY_ID}`, ENTRY_SNAPSHOT],
      [`/fpl/entry/${ENTRY_ID}/`, ENTRY_SNAPSHOT.entry],
      [`/fpl/entry/${ENTRY_ID}/event/1/picks/`, ENTRY_SNAPSHOT.picks],
      ['/fpl/event/1/live/', LIVE_WITH_SALAH_CAPTAIN],
      ['/fpl/fixtures-slim', []],
    ]);
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.origin === appOrigin) return route.continue();
      if (url.origin !== WORKER_ORIGIN) return route.abort();
      const json = responses.get(url.pathname);
      if (json !== undefined) return route.fulfill({ json });
      // The full dashboard also asks for optional cohort and kit data. Missing
      // fixture values are explicit and never fall through to a real worker.
      return route.fulfill({ status: 404, json: { error: 'not in What-If fixture' } });
    });
  }
);

When('I click the What if? button on the captain tile', async ({ page }) => {
  await page.getByTestId(SELECTOR.CaptainAction).click();
});

Then('the what-if panel is visible showing captain alternatives', async ({ page }) => {
  await expect(page.getByText('Change captain to', { exact: true })).toBeVisible();
  await expect(
    page.getByTestId('what-if-panel').getByRole('button', { name: /Haaland/ })
  ).toBeVisible();
});

When('I select Haaland from the what-if panel', async ({ page }) => {
  await page
    .getByTestId('what-if-panel')
    .getByRole('button', { name: /Haaland/ })
    .click();
});

Then('the what-if panel shows eight extra points and a rank gain', async ({ page }) => {
  const result = page.getByTestId(SELECTOR.Result);
  await expect(result.getByText('+8', { exact: true })).toBeVisible();
  await expect(result.getByText(/^↑ [1-9][0-9,]* rank$/)).toBeVisible();
});

When('I click Reset in the what-if panel', async ({ page }) => {
  await expect(page.getByTestId(SELECTOR.Result)).toBeVisible();
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
});

Then('the what-if panel shows no simulation result', async ({ page }) => {
  await expect(page.getByText('Change captain to', { exact: true })).toBeVisible();
  await expect(page.getByTestId(SELECTOR.Result)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Reset', exact: true })).toHaveCount(0);
});

Then('the what-if panel is scrolled into view', async ({ page }) => {
  await expect(page.getByText('Change captain to', { exact: true })).toBeInViewport();
  await expect(
    page.getByTestId('what-if-panel').getByRole('button', { name: /Haaland/ })
  ).toBeInViewport();
});
