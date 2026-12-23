Feature: Stripe webhook and delayed payment methods

  A delayed payment method, such as a bank debit, completes checkout before the
  money arrives. The tier is granted only when Stripe reports the session paid.

  Scenario: checkout.session.completed for a payment that has not arrived leaves the tier alone
    Given a checkout.session.completed event for Pro Lifetime that is still unpaid
    When the webhook handler processes the event
    Then the response status is 200
    And the profiles table is not updated

  Scenario: checkout.session.async_payment_succeeded grants the tier once the payment arrives
    Given a checkout.session.async_payment_succeeded event for Pro Lifetime
    When the webhook handler processes the event
    Then the user's profile tier becomes 'pro'
    And the stripe_customer_id is stored on the profile

  Scenario: checkout.session.async_payment_failed leaves the tier alone
    Given a checkout.session.async_payment_failed event for Pro Lifetime
    When the webhook handler processes the event
    Then the profiles table is not updated

  Scenario: a subscription checkout that needs no payment yet still grants the tier
    Given a checkout.session.completed event for Pro Monthly with no payment required
    When the webhook handler processes the event
    Then the user's profile tier becomes 'pro'
