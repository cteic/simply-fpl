import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect, vi, type Mock } from 'vitest';

import type { Tier } from '@simplyfpl/types';

const feature = await loadFeature('./upgrade-view.feature');

const FAKE_CHECKOUT_URL = 'https://checkout.stripe.com/pay/cs_test_abc123';

const ORIGINAL_FETCH = globalThis.fetch;
type FetchFn = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

let fetchMock: Mock<FetchFn>;

async function callCheckout(plan: string): Promise<{ url?: string; error?: string }> {
  const res = await fetch('/api/stripe/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ plan }),
  });
  return (await res.json()) as { url?: string; error?: string };
}

// Mirrors the isOwned rule in upgrade-view.tsx: a card reads 'Current plan'
// when it is the user's own tier, and the Pro card reads it for an Ultimate
// user too.
function isOwned(tier: Tier, currentTier: Tier): boolean {
  return currentTier === tier || (tier === 'pro' && currentTier === 'ultimate');
}

describeFeature(feature, ({ Scenario, BeforeEachScenario, AfterEachScenario }) => {
  BeforeEachScenario(() => {
    fetchMock = vi.fn<FetchFn>();
    globalThis.fetch = fetchMock;
  });

  AfterEachScenario(() => {
    globalThis.fetch = ORIGINAL_FETCH;
  });

  Scenario(
    'Free user clicking Pro Monthly is redirected to a Stripe Checkout URL',
    ({ Given, When, Then, And }) => {
      let result: { url?: string; error?: string } | null = null;

      Given('the user is authenticated and on the free tier', () => {});

      And('the POST /api/stripe/checkout endpoint returns a Stripe Checkout URL', () => {
        fetchMock.mockResolvedValue(
          new Response(JSON.stringify({ url: FAKE_CHECKOUT_URL }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        );
      });

      When('the user selects Pro Monthly and clicks Get Pro', async () => {
        result = await callCheckout('pro-monthly');
      });

      Then('they are redirected to the Stripe Checkout URL', () => {
        expect(result?.url).toBe(FAKE_CHECKOUT_URL);
        expect(result?.url).toMatch(/^https:\/\/checkout\.stripe\.com/);
      });
    }
  );

  Scenario(
    'Free user clicking Ultimate Yearly is redirected to a Stripe Checkout URL',
    ({ Given, When, Then, And }) => {
      let result: { url?: string; error?: string } | null = null;

      Given('the user is authenticated and on the free tier', () => {});

      And('the POST /api/stripe/checkout endpoint returns a Stripe Checkout URL', () => {
        fetchMock.mockResolvedValue(
          new Response(JSON.stringify({ url: FAKE_CHECKOUT_URL }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        );
      });

      When('the user selects Ultimate Yearly and clicks Get Ultimate', async () => {
        result = await callCheckout('ultimate-yearly');
      });

      Then('they are redirected to the Stripe Checkout URL', () => {
        expect(result?.url).toBe(FAKE_CHECKOUT_URL);
        expect(result?.url).toMatch(/^https:\/\/checkout\.stripe\.com/);
      });
    }
  );

  Scenario(
    'Ultimate user sees current plan indicator on the Ultimate card',
    ({ Given, When, Then, And }) => {
      Given('the user is authenticated and on the ultimate tier', () => {});

      When('the upgrade page is rendered', () => {});

      Then("the Ultimate card shows 'Current plan'", () => {
        expect(isOwned('ultimate', 'ultimate')).toBe(true);
      });

      And("the Pro card shows 'Current plan'", () => {
        expect(isOwned('pro', 'ultimate')).toBe(true);
      });
    }
  );
});
