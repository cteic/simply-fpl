import { readFileSync } from 'node:fs';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect, vi } from 'vitest';

import type { RateLimitBindings } from './env';
import { enforceRateLimit, RATE_LIMITS } from './rate-limit';
import { makeFakeRateLimiter, makeThrowingRateLimiter } from './test-support/fake-rate-limiter';

const CLIENT_IP = '203.0.113.7';

interface RateLimitBlock {
  name: string;
  namespaceId: string;
  period: number;
}

/** Reads the [[ratelimits]] blocks from wrangler.toml. Enough TOML for this file only. */
function readRateLimitBlocks(): RateLimitBlock[] {
  const toml = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8');
  return toml
    .split('[[ratelimits]]')
    .slice(1)
    .map((block) => ({
      name: /^name = "([^"]+)"/m.exec(block)?.[1] ?? '',
      namespaceId: /^namespace_id = "([^"]+)"/m.exec(block)?.[1] ?? '',
      period: Number(/period = (\d+)/.exec(block)?.[1]),
    }));
}

const feature = await loadFeature('./rate-limit.feature');

describeFeature(feature, ({ Scenario, BeforeEachScenario, AfterEachScenario }) => {
  let env: Partial<RateLimitBindings>;
  let response: Response | null;
  let blocks: RateLimitBlock[];

  BeforeEachScenario(() => {
    env = {};
    response = null;
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  AfterEachScenario(() => {
    vi.restoreAllMocks();
  });

  async function makeStatusRequests(count: number): Promise<void> {
    for (let i = 0; i < count; i += 1) {
      response = await enforceRateLimit(env, CLIENT_IP, RATE_LIMITS.status);
    }
  }

  Scenario('A request under the limit goes through', ({ Given, When, Then }) => {
    Given('the status limiter allows 10 requests per minute', () => {
      env = { RL_STATUS: makeFakeRateLimiter(10) };
    });
    When('the client IP makes its 10th status request this minute', async () => {
      await makeStatusRequests(10);
    });
    Then('the request is not rate limited', () => {
      expect(response).toBeNull();
    });
  });

  Scenario(
    'The request over the limit gets a 429 with Retry-After',
    ({ Given, When, Then, And }) => {
      Given('the status limiter allows 10 requests per minute', () => {
        env = { RL_STATUS: makeFakeRateLimiter(10) };
      });
      When('the client IP makes its 11th status request this minute', async () => {
        await makeStatusRequests(11);
      });
      Then('the response status is 429', () => {
        expect(response?.status).toBe(429);
      });
      And('the Retry-After header is "60"', () => {
        expect(response?.headers.get('Retry-After')).toBe('60');
      });
      And('the body reports "rate_limited" with retryAfterSeconds 60', async () => {
        expect(await response?.json()).toEqual({ error: 'rate_limited', retryAfterSeconds: 60 });
      });
    }
  );

  Scenario('Routes that share a binding keep separate counters', ({ Given, When, Then, And }) => {
    Given('the client IP has used its prices allowance for this minute', async () => {
      env = { RL_SLIM: makeFakeRateLimiter(60) };
      for (let i = 0; i < 60; i += 1) {
        await enforceRateLimit(env, CLIENT_IP, RATE_LIMITS.prices);
      }
    });
    When('the client IP requests the slim bootstrap', async () => {
      response = await enforceRateLimit(env, CLIENT_IP, RATE_LIMITS.bootstrapSlim);
    });
    Then('the request is not rate limited', () => {
      expect(response).toBeNull();
    });
    And('a further prices request gets a 429', async () => {
      const prices = await enforceRateLimit(env, CLIENT_IP, RATE_LIMITS.prices);
      expect(prices?.status).toBe(429);
    });
  });

  Scenario('A throwing limiter lets the request through', ({ Given, When, Then }) => {
    Given('the status limiter throws on every call', () => {
      env = { RL_STATUS: makeThrowingRateLimiter() };
    });
    When('the client IP makes a status request', async () => {
      await makeStatusRequests(1);
    });
    Then('the request is not rate limited', () => {
      expect(response).toBeNull();
    });
  });

  Scenario('A missing binding lets the request through', ({ Given, When, Then }) => {
    Given('the worker has no status limiter binding', () => {
      env = {};
    });
    When('the client IP makes a status request', async () => {
      await makeStatusRequests(1);
    });
    Then('the request is not rate limited', () => {
      expect(response).toBeNull();
    });
  });

  Scenario('wrangler.toml declares every binding the rules use', ({ When, Then, And }) => {
    When('wrangler.toml is read', () => {
      blocks = readRateLimitBlocks();
    });
    Then("every rule's binding has a [[ratelimits]] block with period 60", () => {
      for (const rule of Object.values(RATE_LIMITS)) {
        const block = blocks.find(({ name }) => name === rule.binding);
        expect(block, rule.binding).toBeDefined();
        expect(block?.period, rule.binding).toBe(60);
      }
    });
    And('every namespace_id is a unique positive integer', () => {
      const ids = blocks.map(({ namespaceId }) => namespaceId);
      for (const id of ids) expect(id).toMatch(/^[1-9]\d*$/);
      expect(new Set(ids).size).toBe(ids.length);
    });
  });
});
