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
resolveLeagueAccess({ tier, leagueId, season, now, passes, userEntryId, coveredEntryIds }) -> 'free' | 'pro'
```

It returns `'pro'` when the user's own tier is Pro or above, or when an active pass exists for `leagueId` and `userEntryId` is in `coveredEntryIds`. A pass is active when its `season` equals the `season` input and `now` is before its `expires_at`. The function is pure, so the caller passes `now` and `season` in. It never reads a clock. League-scoped screens call this. Everything else keeps calling `resolveTier`.

### 4.2 Storage

```
league_passes
  id, league_id, season, purchaser_user_id,
  stripe_payment_intent_id, member_cap, created_at, expires_at
```

Row Level Security: any signed-in user may read a pass by `league_id`. Only the Stripe webhook, using the service role, may insert. `expires_at` is the day after the season's last gameweek.

### 4.3 Membership check

The server checks membership, not the client.

The member list is the union of two parts of the FPL league response: `standings.results` on every page, and `new_entries.results`. Managers who join mid-season sit in `new_entries` until the next gameweek is scored and are absent from the standings (`docs/notes/fpl-league-paging.md`). Standings alone would deny them the pass.

The Worker's slim league summary drops `new_entries`, and the `FplLeague` type omits it. PR 2 adds the field to the type and a Worker route that returns the full member ID list for a league, cached for a short time.

Because an entry link is a claim, a stranger could claim an entry in a league that holds a pass. The scope limits the damage: they would see Pro features for a league they are not in, and nothing else. This RFC accepts that.

### 4.4 Purchase

Stripe Checkout in one-off payment mode, started from a "Unlock for the whole league" button on the league screens. The webhook writes the row. The success page shows the share link and a ready-made message.

### 4.5 Size cap

A pass covers leagues up to a member cap. Above the cap the button is hidden. This keeps the global league and large public leagues out.

Hiding the button does nothing once a pass is sold, because a league can grow afterwards. The access check enforces the cap too:

- `league_pass_members (pass_id, entry_id, added_at)` records who the pass covers.
- At purchase the server writes every current member, and refuses the sale if the league is over the cap.
- When a later joiner first opens a league screen, the server adds them only if the count is below `member_cap`.
- `coveredEntryIds` in section 4.1 is read from this table, not from the live member list. A league that grows past the cap keeps its first `member_cap` members covered and nobody else.

## 5. How we know it works

- `resolveLeagueAccess` gets Gherkin scenarios for: own Pro tier, pass plus covered member, pass plus non-member, the same pass before and after `expires_at`, a pass from the previous season, and a joiner who arrives after the cap is full.
- The member-list route gets a scenario with a manager present only in `new_entries`.
- The webhook gets a spec for a replayed event: the second delivery must not write a second row.
- Success measure after launch: accounts created per pass sold. The case for this RFC rests on that number being well above 1.

## 6. Risks

- **It undercuts personal Pro.** A member in a passed league has less reason to pay alone. Their other leagues stay locked, which is the upsell.
- **Refunds and disputes.** A one-off payment has no cancel flow. Policy needed, see section 8.
- **Season rollover.** FPL league IDs persist across seasons. `season` in the table stops an old pass applying to a new season.

## 7. Follow-up PRs

1. `feat(features)`: `resolveLeagueAccess`, pure, with scenarios.
2. `feat(web)` and `feat(worker)`: `league_passes` and `league_pass_members` migrations with RLS, the full member-list route including `new_entries`, and the Stripe one-off Checkout route plus webhook branch.
3. `feat(ui)` and `feat(web)`: unlock button, success page with share link, behind `NEXT_PUBLIC_FEATURE_LEAGUE_PASS`.
4. `refactor(web)`: league-scoped screens switch from `resolveTier` to `resolveLeagueAccess`.

PR 1 can start now. PRs 2 and 3 wait on section 8.

## 8. Decisions Pete needs to make

1. **Price.** One figure for the season. Personal Pro is €25 a year, so a pass must sit well above that.
2. **Member cap.** 20, 30 or 50? Also confirm the rule in section 4.5: joiners after the cap is full are not covered.
3. **Mid-season price.** Same price in March as in August, or pro-rated?
4. **Refund policy.** What we offer when the purchaser asks for the money back.
5. **VAT.** A one-off sale to EU consumers has VAT rules that differ from a subscription. Unverified: I have not checked how the current Stripe tax setup handles one-off payments.
