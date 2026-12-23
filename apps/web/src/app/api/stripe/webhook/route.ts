import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

import type Stripe from 'stripe';

import type { Tier } from '@simplyfpl/types';

import { getStripeEnv } from '@/lib/env';
import { getStripe } from '@/lib/stripe';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';

function tierFromPriceId(priceId: string, env: ReturnType<typeof getStripeEnv>): Tier | null {
  if (
    priceId === env.pricePROMonthly ||
    priceId === env.pricePROYearly ||
    priceId === env.pricePROLifetime
  ) {
    return 'pro';
  }
  if (
    priceId === env.priceULTIMATEMonthly ||
    priceId === env.priceULTIMATEYearly ||
    priceId === env.priceULTIMATELifetime
  ) {
    return 'ultimate';
  }
  return null;
}

type MarkResult = 'ok' | 'duplicate' | 'error';

async function markProcessed(eventId: string): Promise<MarkResult> {
  const admin = getSupabaseAdminClient();
  const { error } = await admin.from('stripe_events').insert({ id: eventId });
  if (!error) return 'ok';
  if (error.code === '23505') return 'duplicate';
  return 'error';
}

async function releaseClaim(eventId: string): Promise<void> {
  const admin = getSupabaseAdminClient();
  const { error } = await admin.from('stripe_events').delete().eq('id', eventId);
  if (error) {
    console.error(
      `[stripe-webhook] failed to release claim for event ${eventId}: ${error.message}`
    );
  }
}

interface ProfileTierUpdate {
  userId: string;
  tier: Tier;
  customerId?: string | undefined;
  subscriptionId?: string | null;
}

async function setProfileTier(
  admin: ReturnType<typeof getSupabaseAdminClient>,
  { userId, tier, customerId, subscriptionId }: ProfileTierUpdate
) {
  const update: {
    tier: Tier;
    stripe_customer_id?: string;
    stripe_subscription_id?: string | null;
  } = { tier };
  if (customerId) update.stripe_customer_id = customerId;
  if (subscriptionId !== undefined) update.stripe_subscription_id = subscriptionId;
  const { error } = await admin.from('profiles').update(update).eq('id', userId);
  if (error) throw new Error(`profiles update failed: ${error.message}`);
}

// Subscription events only apply to the subscription the profile currently holds. An older
// subscription on the same customer (for example after a lifetime upgrade) must not change the tier.
async function findProfileForSubscription(
  admin: ReturnType<typeof getSupabaseAdminClient>,
  customerId: string,
  subscriptionId: string
): Promise<{ id: string } | null> {
  const { data: profile } = await admin
    .from('profiles')
    .select('id, stripe_subscription_id')
    .eq('stripe_customer_id', customerId)
    .maybeSingle();
  if (profile?.stripe_subscription_id !== subscriptionId) return null;
  return { id: profile.id };
}

async function revertTierToFree(customerId: string) {
  const admin = getSupabaseAdminClient();
  const { data: profile } = await admin
    .from('profiles')
    .select('id')
    .eq('stripe_customer_id', customerId)
    .maybeSingle();
  if (!profile) return;
  const { error } = await admin.from('profiles').update({ tier: 'free' }).eq('id', profile.id);
  if (error) throw new Error(`profiles revert failed: ${error.message}`);
}

async function handleCheckoutCompleted(session: Stripe.Checkout.Session) {
  const userId = session.metadata?.['user_id'];
  const targetTier = session.metadata?.['target_tier'] as Tier | undefined;

  if (!userId || !targetTier) return;

  // A delayed payment method completes checkout before the money arrives. The tier is granted
  // when Stripe reports the session paid: here, or on checkout.session.async_payment_succeeded.
  if (session.payment_status !== 'paid' && session.payment_status !== 'no_payment_required') {
    return;
  }

  const admin = getSupabaseAdminClient();
  const customerId = typeof session.customer === 'string' ? session.customer : undefined;
  const subscriptionId =
    typeof session.subscription === 'string' ? session.subscription : undefined;

  // setProfileTier with subscriptionId=null clears any prior subscription reference (covers lifetime mode).
  await setProfileTier(admin, {
    userId,
    tier: targetTier,
    customerId,
    subscriptionId: subscriptionId ?? null,
  });
}

async function handleSubscriptionUpdated(
  subscription: Stripe.Subscription,
  env: ReturnType<typeof getStripeEnv>
) {
  const customerId = typeof subscription.customer === 'string' ? subscription.customer : null;
  if (!customerId) return;

  if (
    subscription.status !== 'active' &&
    subscription.status !== 'trialing' &&
    subscription.status !== 'past_due'
  ) {
    await handleSubscriptionDeleted(subscription);
    return;
  }

  const priceId = subscription.items.data[0]?.price.id;
  if (!priceId) return;

  const tier = tierFromPriceId(priceId, env);
  if (!tier) return;

  const admin = getSupabaseAdminClient();
  const profile = await findProfileForSubscription(admin, customerId, subscription.id);
  if (!profile) return;

  await setProfileTier(admin, {
    userId: profile.id,
    tier,
    customerId,
    subscriptionId: subscription.id,
  });
}

async function handleSubscriptionDeleted(subscription: Stripe.Subscription) {
  const customerId = typeof subscription.customer === 'string' ? subscription.customer : null;
  if (!customerId) return;

  const admin = getSupabaseAdminClient();
  const profile = await findProfileForSubscription(admin, customerId, subscription.id);
  if (!profile) return;

  const { error } = await admin
    .from('profiles')
    .update({ tier: 'free', stripe_subscription_id: null })
    .eq('id', profile.id);
  if (error) throw new Error(`profiles update failed: ${error.message}`);
}

async function handleChargeRefunded(charge: Stripe.Charge) {
  // partial refunds leave the tier unchanged; only a full refund triggers a downgrade
  if (!charge.refunded) return;
  const customerId = typeof charge.customer === 'string' ? charge.customer : null;
  if (!customerId) return;
  await revertTierToFree(customerId);
}

async function handleDisputeCreated(dispute: Stripe.Dispute) {
  // preemptive revoke on dispute — downgrade immediately rather than waiting for outcome
  let customerId: string | null;
  if (typeof dispute.charge === 'string') {
    const charge = await getStripe().charges.retrieve(dispute.charge);
    customerId = typeof charge.customer === 'string' ? charge.customer : null;
  } else {
    customerId = typeof dispute.charge.customer === 'string' ? dispute.charge.customer : null;
  }
  if (!customerId) return;
  await revertTierToFree(customerId);
}

async function dispatchEvent(event: Stripe.Event, env: ReturnType<typeof getStripeEnv>) {
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded':
      await handleCheckoutCompleted(event.data.object);
      break;

    case 'customer.subscription.updated':
      await handleSubscriptionUpdated(event.data.object, env);
      break;

    case 'customer.subscription.deleted':
      await handleSubscriptionDeleted(event.data.object);
      break;

    case 'charge.refunded':
      await handleChargeRefunded(event.data.object);
      break;

    case 'charge.dispute.created':
      await handleDisputeCreated(event.data.object);
      break;

    default:
      break;
  }
}

export async function POST(request: NextRequest) {
  const sig = request.headers.get('stripe-signature');
  if (!sig) {
    return NextResponse.json({ error: 'Missing stripe-signature header' }, { status: 400 });
  }

  const env = getStripeEnv();
  const rawBody = await request.text();

  let event: Stripe.Event;
  try {
    event = await getStripe().webhooks.constructEventAsync(rawBody, sig, env.webhookSecret);
  } catch {
    return NextResponse.json({ error: 'Webhook signature verification failed' }, { status: 400 });
  }

  const claim = await markProcessed(event.id);
  if (claim === 'duplicate') {
    return NextResponse.json({ received: true });
  }
  if (claim === 'error') {
    return NextResponse.json({ error: 'Failed to record event' }, { status: 500 });
  }

  try {
    await dispatchEvent(event, env);
  } catch {
    await releaseClaim(event.id);
    return NextResponse.json({ error: 'Handler error' }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
