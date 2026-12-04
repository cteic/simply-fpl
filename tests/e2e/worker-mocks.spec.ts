import { expect, test } from '@playwright/test';

import { collectPageErrors } from './_helpers/page-errors';
import { installWorkerMocks, WORKER_URL } from './_helpers/worker-mocks';

test('a worker request with no mock is reported as a browser error naming the URL', async ({
  page,
}) => {
  await installWorkerMocks(page);
  const collector = collectPageErrors(page);
  await page.goto('/');

  const unmockedUrl = `${WORKER_URL}/fpl/no-such-endpoint/`;
  const status = await page.evaluate(async (url: string) => (await fetch(url)).status, unmockedUrl);

  expect(status, 'the unmocked request should get an answer, not a network error').toBe(501);
  expect(collector.errors).toContain(`unmocked worker call: GET ${unmockedUrl}`);
});
