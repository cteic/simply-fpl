import type { NextRequest } from 'next/server';

import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect, vi } from 'vitest';

const feature = await loadFeature('./webhook-async-payment.feature');

const FAKE_USER_ID = 'user-abc-123';
const FAKE_CUSTOMER_ID = 'cus_test123';

const constructEventAsync = vi.fn();
const profileUpdate = vi.fn();

vi.mock('@/lib/stripe', () => ({
  getStripe: () => ({ webhooks: { constructEventAsync } }),
}));

vi.mock('@/lib/env', () => ({
  getStripeEnv: () => ({ secretKey: 'sk_test', webhookSecret: 'whsec_test' }),
}));

vi.mock('@/lib/supabase-admin', () => ({
  getSupabaseAdminClient: () => ({
    from: (table: string) => {
      if (table === 'stripe_events') {
        return { insert: () => Promise.resolve({ error: null }) };
      }
      return {
        update: (data: unknown) => ({
          eq: () => {
            profileUpdate(data);
            return Promise.resolve({ error: null });
          },
        }),
      };
    },
  }),
}));

function makeRequest(): NextRequest {
  return {
    headers: { get: (h: string) => (h === 'stripe-signature' ? 'stripe-sig-mock' : null) },
    text: () => Promise.resolve('{}'),
  } as unknown as NextRequest;
}

interface SessionEvent {
  type: string;
  mode: 'payment' | 'subscription';
  paymentStatus: 'paid' | 'unpaid' | 'no_payment_required';
}

function givenSessionEvent({ type, mode, paymentStatus }: SessionEvent): void {
  constructEventAsync.mockResolvedValue({
    id: 'evt_async_1',
    type,
    data: {
      object: {
        id: 'cs_test',
        mode,
        payment_status: paymentStatus,
        customer: FAKE_CUSTOMER_ID,
        subscription: mode === 'subscription' ? 'sub_test456' : null,
        metadata: { user_id: FAKE_USER_ID, target_tier: 'pro' },
      },
    },
  });
}

async function processEvent(): Promise<Response> {
  const { POST } = await import('./route');
  return POST(makeRequest());
}

describeFeature(feature, ({ Scenario, BeforeEachScenario }) => {
  let response: Response;

  BeforeEachScenario(() => {
    constructEventAsync.mockReset();
    profileUpdate.mockReset();
  });

  Scenario(
    'checkout.session.completed for a payment that has not arrived leaves the tier alone',
    ({ Given, When, Then, And }) => {
      Given('a checkout.session.completed event for Pro Lifetime that is still unpaid', () => {
        givenSessionEvent({
          type: 'checkout.session.completed',
          mode: 'payment',
          paymentStatus: 'unpaid',
        });
      });
      When('the webhook handler processes the event', async () => {
        response = await processEvent();
      });
      Then('the response status is 200', () => {
        expect(response.status).toBe(200);
      });
      And('the profiles table is not updated', () => {
        expect(profileUpdate).not.toHaveBeenCalled();
      });
    }
  );

  Scenario(
    'checkout.session.async_payment_succeeded grants the tier once the payment arrives',
    ({ Given, When, Then, And }) => {
      Given('a checkout.session.async_payment_succeeded event for Pro Lifetime', () => {
        givenSessionEvent({
          type: 'checkout.session.async_payment_succeeded',
          mode: 'payment',
          paymentStatus: 'paid',
        });
      });
      When('the webhook handler processes the event', async () => {
        response = await processEvent();
      });
      Then("the user's profile tier becomes 'pro'", () => {
        expect(profileUpdate).toHaveBeenCalledWith(expect.objectContaining({ tier: 'pro' }));
      });
      And('the stripe_customer_id is stored on the profile', () => {
        expect(profileUpdate).toHaveBeenCalledWith(
          expect.objectContaining({ stripe_customer_id: FAKE_CUSTOMER_ID })
        );
      });
    }
  );

  Scenario(
    'checkout.session.async_payment_failed leaves the tier alone',
    ({ Given, When, Then }) => {
      Given('a checkout.session.async_payment_failed event for Pro Lifetime', () => {
        givenSessionEvent({
          type: 'checkout.session.async_payment_failed',
          mode: 'payment',
          paymentStatus: 'unpaid',
        });
      });
      When('the webhook handler processes the event', async () => {
        response = await processEvent();
      });
      Then('the profiles table is not updated', () => {
        expect(profileUpdate).not.toHaveBeenCalled();
      });
    }
  );

  Scenario(
    'a subscription checkout that needs no payment yet still grants the tier',
    ({ Given, When, Then }) => {
      Given('a checkout.session.completed event for Pro Monthly with no payment required', () => {
        givenSessionEvent({
          type: 'checkout.session.completed',
          mode: 'subscription',
          paymentStatus: 'no_payment_required',
        });
      });
      When('the webhook handler processes the event', async () => {
        response = await processEvent();
      });
      Then("the user's profile tier becomes 'pro'", () => {
        expect(profileUpdate).toHaveBeenCalledWith(expect.objectContaining({ tier: 'pro' }));
      });
    }
  );
});
