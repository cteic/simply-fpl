import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect, vi } from 'vitest';

import {
  createAnthropicModule,
  createSupabaseAdminModule,
  createSupabaseServerModule,
  drainStream,
  importRoute,
  makeRequest,
  resetFrankAskState,
  seedRows,
  state,
} from './__tests__/frank-ask-harness';

const feature = await loadFeature('./frank-ask-effort.feature');

vi.mock('@anthropic-ai/sdk', () => createAnthropicModule());

vi.mock('@/lib/supabase-server', () => createSupabaseServerModule());

vi.mock('@/lib/supabase-admin', () => createSupabaseAdminModule());

function requestedEffort(): unknown {
  const args: unknown = state.mockAnthropicStream.mock.calls.at(-1)?.[0];
  if (typeof args !== 'object' || args === null) return undefined;
  const outputConfig: unknown = Reflect.get(args, 'output_config');
  if (typeof outputConfig !== 'object' || outputConfig === null) return undefined;
  return Reflect.get(outputConfig, 'effort');
}

describeFeature(feature, ({ Scenario, BeforeEachScenario }) => {
  BeforeEachScenario(() => {
    resetFrankAskState();
  });

  Scenario('the ask route asks the model for low effort', ({ Given, When, Then }) => {
    Given('a signed-in Ultimate user with 0 queries this month', () => {
      seedRows(0);
    });

    When('they ask Frank a question', async () => {
      const { POST } = await importRoute();
      await drainStream(await POST(makeRequest()));
    });

    Then('the model request sets effort to low', () => {
      expect(requestedEffort()).toBe('low');
    });
  });
});
