# RFC 010: League Pass (one manager pays, the whole mini-league gets Pro)

Status: Draft
Author: Pete
Last updated: 2026-12-08
Workstream slug: `league-pass`
Depends on: Stripe subscriptions (`packages/features/src/subscriptions/entitlement.ts`); RFC 008 and RFC 009 (the features the pass unlocks).

## 1. Problem statement

Rivalry features are worth more when the rival uses them too. A win meter is fun alone. It is a group-chat event when all 12 managers watch it.

Today every manager pays alone. Most will not. Every mini-league has one organiser who already chases people for the entry fee, and that person will pay once for everyone.

One payer brings 10 to 20 users. No other item on the roadmap acquires users at that rate.

## 2. Current state

- `Tier` is `'free' | 'pro' | 'ultimate'`, resolved per user by `resolveTier`.
- Stripe runs in subscription mode only.
- A user links one FPL entry ID to their profile. FPL has no sign-in we can check against, so the link is a claim, not proof.
- `/press/[leagueId]` and `/rivals/[leagueId]` are the league-scoped screens.

## 3. Goals / non-goals

### Goals

- One purchase unlocks Pro-level features for every member of one mini-league, **inside that league's screens only**, for one season.
- Members need a free account and a linked entry. Nothing else.
- The purchaser gets a share link built for the group chat.

### Non-goals

- Ultimate features. Frank on-demand stays a personal purchase.
- Public leagues with thousands of members.
- League chat. Deferred, and this is where it would live.

## 4. Design

### 4.1 Entitlement is scoped, not global

A pass does not change the user's `Tier`. A new function answers a narrower question:

```
resolveLeagueAccess({ tier, leagueId, passes, userEntryId, memberEntryIds }) -> 'free' | 'pro'
```

It returns `'pro'` when the user's own tier is Pro or above, or when an active pass exists for `leagueId` and `userEntryId` is in `memberEntryIds`. League-scoped screens call this. Everything else keeps calling `resolveTier`.

### 4.2 Storage

```
league_passes
  id, league_id, season, purchaser_user_id,
  stripe_payment_intent_id, member_cap, created_at, expires_at
```

Row Level Security: any signed-in user may read a pass by `league_id`. Only the Stripe webhook, using the service role, may insert. `expires_at` is the day after the season's last gameweek.

### 4.3 Membership check

Membership comes from the league standings the Worker already fetches and caches. The server checks it, not the client.

Because an entry link is a claim, a stranger could claim an entry in a league that holds a pass. The scope limits the damage: they would see Pro features for a league they are not in, and nothing else. This RFC accepts that.

### 4.4 Purchase

Stripe Checkout in one-off payment mode, started from a "Unlock for the whole league" button on the league screens. The webhook writes the row. The success page shows the share link and a ready-made message.

### 4.5 Size cap

A pass covers leagues up to a member cap. Above the cap the button is hidden. This keeps the global league and large public leagues out.

## 5. How we know it works

- `resolveLeagueAccess` gets Gherkin scenarios for: own Pro tier, pass plus member, pass plus non-member, expired pass, league over the cap.
- The webhook gets a spec for a replayed event: the second delivery must not write a second row.
- Success measure after launch: accounts created per pass sold. The case for this RFC rests on that number being well above 1.

## 6. Risks

- **It undercuts personal Pro.** A member in a passed league has less reason to pay alone. Their other leagues stay locked, which is the upsell.
- **Refunds and disputes.** A one-off payment has no cancel flow. Policy needed, see section 8.
- **Season rollover.** FPL league IDs persist across seasons. `season` in the table stops an old pass applying to a new season.

## 7. Follow-up PRs

1. `feat(features)`: `resolveLeagueAccess`, pure, with scenarios.
2. `feat(web)`: `league_passes` migration with RLS, and the Stripe one-off Checkout route plus webhook branch.
3. `feat(ui)` and `feat(web)`: unlock button, success page with share link, behind `NEXT_PUBLIC_FEATURE_LEAGUE_PASS`.
4. `refactor(web)`: league-scoped screens switch from `resolveTier` to `resolveLeagueAccess`.

PR 1 can start now. PRs 2 and 3 wait on section 8.

## 8. Decisions Pete needs to make

1. **Price.** One figure for the season. Personal Pro is €25 a year, so a pass must sit well above that.
2. **Member cap.** 20, 30 or 50?
3. **Mid-season price.** Same price in March as in August, or pro-rated?
4. **Refund policy.** What we offer when the purchaser asks for the money back.
5. **VAT.** A one-off sale to EU consumers has VAT rules that differ from a subscription. Unverified: I have not checked how the current Stripe tax setup handles one-off payments.
