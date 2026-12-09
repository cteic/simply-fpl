# RFC 008: Rival Dossier (scouting report on a named rival)

Status: Draft
Author: Pete
Last updated: 2026-12-08
Workstream slug: `rival-dossier`
Depends on: RFC 002 (rivals view, supplies the rival list and the screen this lives on); Frank on-demand (`apps/web/src/app/api/frank/ask/route.ts`, supplies the quota and the server-side model call); the season archive (`var/season-archive/2025-26/league-936326`, supplies the backtest data).

## 1. Problem statement

The rivals view shows what a rival owns **now**. It says nothing about what they will do **next**. A manager chasing Dave wants one answer before the deadline: "what is Dave likely to do, and should I cover it or go against it?"

No competitor answers that for a named rival. LiveFPL shows ownership. Paid tools show projected points for the field. Neither profiles the one person you want to beat.

This is the strongest reason to pay for Ultimate that we can build from data we already fetch.

### Naming

"Scout" is taken. `/scout` and `scout-events.ts` already mean Frank's inbox on **your own** squad. This feature is the **Rival Dossier** everywhere: code, flag, copy.

## 2. Current state

- `packages/features/src/rivals/` picks the rivals (`select-rivals.ts`: 2 above, 2 below, or the whole league under 19 managers) and computes current differentials (`compute-differentials.ts`).
- The Worker passthrough already allows `/entry/{id}/history/` and `/entry/{id}/transfers/` (`apps/worker/src/passthrough.ts:16-17`). `createFplClient` has no method for either yet.
- Frank on-demand is Ultimate only, with a monthly quota (soft 50, hard 80) in the `frank_queries` table.
- The archive holds one full mini-league for 2025-26: standings plus per-manager entry data for 38 gameweeks.
- Picks for the **upcoming** gameweek are not readable before the deadline. `FplEntrySnapshot.picksAvailable` exists for this reason. The dossier therefore predicts. It cannot observe.

Unverified: whether `/entry/{id}/transfers/` shows a rival's transfers before the deadline passes. PR 1 checks this against a live entry. If it does, section 5 gains a "confirmed moves" block.

## 3. Goals / non-goals

### Goals

- For each rival in the window, show a **tendency profile** built from their season so far.
- Predict their **captain** for the next gameweek, with a measured accuracy number.
- Give one **recommendation**: cover a named player, or attack with a named differential.
- Every number the user sees comes from a pure function. The model writes the sentence, never the number.
- Stay inside the existing rivals screen. No new nav item.

### Non-goals

- Predicting exact transfers. Too noisy to be honest about.
- Profiling managers outside the user's own leagues.
- A messenger or league chat. Deferred.

## 4. What the user sees

On `/rivals/[leagueId]`, each rival row expands to a dossier panel.

| Block           | Example                                                                                  | Source              |
| --------------- | ---------------------------------------------------------------------------------------- | ------------------- |
| Captain call    | "Likely captain: Haaland. Dave has captained his most-owned premium 11 of 14 weeks."     | `predictCaptain`    |
| Habits          | "Takes a hit 1 week in 4. Takes more hits when behind."                                  | `buildRivalProfile` |
| Chips           | "Bench Boost and Triple Captain left. Played Wildcard in GW9."                           | history endpoint    |
| Forced moves    | "2 flagged starters. 1 free transfer (estimated)."                                       | bootstrap + history |
| Plan (Ultimate) | "Cover Palmer: Dave owns him, you do not, and he has two home games. Your edge is Isak." | Frank               |

## 5. Architecture

Three layers, each in the package the repo rules assign it to.

```
Worker  GET /rival-profile/{entryId}
          history + transfers + picks for every finished GW
          finished-GW picks cached without expiry (they never change)
          -> RivalSeasonData

fpl-client  buildRivalProfile(RivalSeasonData, bootstrap) -> RivalProfile   (pure)
            predictCaptain(RivalProfile, squad, bootstrap) -> CaptainCall   (pure)

features    useRivalDossier(leagueId, rivalEntryId)                          (React Query)

web         POST /api/frank/dossier   server-side model call, Ultimate only
ui          RivalDossier component (Tamagui)
```

### 5.1 Profile fields (`RivalProfile`)

| Field                     | Definition                                                                    |
| ------------------------- | ----------------------------------------------------------------------------- |
| `captainLoyalty`          | Share of gameweeks where the captain was the highest-owned player in their XI |
| `favouriteCaptains`       | Top 3 captains by count                                                       |
| `hitRate`                 | Gameweeks with `event_transfers_cost > 0`, divided by gameweeks played        |
| `hitsWhenBehind`          | Same rate, only for weeks they started below the user in the league           |
| `templateScore`           | Mean field ownership of their XI, averaged over the season                    |
| `chipsUsed` / `chipsLeft` | From `history.chips`                                                          |
| `setAndForget`            | Share of gameweeks with zero transfers                                        |
| `transferTiming`          | Median hours before the deadline, from `transfers[].time`                     |
| `flaggedStarters`         | Starters with an injury or doubt flag in bootstrap                            |
| `freeTransfersEstimate`   | Derived from `event_transfers` history, labelled as an estimate               |

### 5.2 Captain prediction

Version 1 is a rule, not a model. If `captainLoyalty` is at or above 0.6, predict the highest-owned player in the squad who is fit and has a fixture. Otherwise predict last week's captain if still owned and fit, else the squad player with the highest `ep_next`.

A rule is easy to explain in the UI and easy to beat later. Section 7 says how we know whether it is good enough.

### 5.3 Frank's plan

`POST /api/frank/dossier` mirrors `/api/frank/ask`: Supabase auth, `resolveFrankAccess`, quota reservation, then one call to the model Frank already uses.

- Input: the rival's `RivalProfile`, the `CaptainCall`, both squads with player names, next-gameweek fixtures.
- Output: structured JSON `{ verdict: 'cover' | 'attack', player, reason, edge }`.
- The prompt forbids new numbers. The route rejects a response containing a number that is absent from the input.
- Cached in KV per `(userEntryId, rivalEntryId, gw)` until the deadline. A cache hit costs no quota.

### 5.4 Cost bound

A first build for one rival costs up to 2 calls plus one picks call per finished gameweek. Finished-gameweek picks never change, so they are stored without expiry. After the first build, each new gameweek costs 3 FPL calls per rival.

The window is 4 rivals. Whole-league mode (under 19 managers) builds lazily: a dossier is fetched when its row is opened, not on page load.

## 6. Tiers

| Tier     | Gets                                                          |
| -------- | ------------------------------------------------------------- |
| Free     | Captain call for one rival per gameweek, as a teaser          |
| Pro      | Full profile and captain call for every rival                 |
| Ultimate | Frank's cover or attack plan, counted against the Frank quota |

## 7. How we know it works

The archive makes this testable before launch. This follows the RFC 006 rule: measure the thing that ships.

**Captain prediction backtest.** For every manager in archive league 936326 and every gameweek from GW6, build the profile from earlier gameweeks only, predict the captain, compare with the real pick.

| Baseline   | Meaning                                          |
| ---------- | ------------------------------------------------ |
| Most-owned | Always predict the field's most-captained player |
| Repeat     | Predict last week's captain                      |

Ship gate: the rule beats both baselines on top-1 accuracy. The measured number goes in the UI copy ("right 7 times in 10") only if the backtest supports it. Unverified today: no accuracy number exists yet.

**Plan grounding check.** A spec feeds fixed profiles to the route with the model mocked, and asserts the number-rejection guard fires on an invented figure. A separate ops script runs 20 real profiles through the live model and reports how many pass the guard.

## 8. Privacy

FPL publishes every manager's team, history and name through its public API. The dossier derives a behaviour summary from that data and shows it only to a user who shares a league with that manager. Nothing is stored beyond the KV cache.

Unverified: whether a derived profile of a named person needs its own line in the privacy policy. That is Pete's call, see section 11.

## 9. Risks

- **Small sample early in a season.** Before GW6 the profile shows "not enough weeks yet" and falls back to the previous season's profile when the archive has one.
- **The rule looks silly on a contrarian manager.** `captainLoyalty` below 0.6 switches the copy from "likely" to "hard to call".
- **FPL rate limits.** Lazy builds and permanent caching of finished gameweeks keep the call count flat.

## 10. Follow-up PRs

Each PR branches off `dev`, lands under a day, and carries its own `.feature` scenarios.

1. `feat(fpl-client)`: `getEntryHistory` and `getEntryTransfers` on the client, types in `packages/types`, MSW handlers. Check the pre-deadline transfers question from section 2.
2. `feat(fpl-client)`: `buildRivalProfile` and `predictCaptain`, pure, with the archive backtest as a spec that prints accuracy against both baselines.
3. `feat(worker)`: `GET /rival-profile/{entryId}` with permanent caching of finished gameweeks.
4. `feat(features)`: `useRivalDossier`, plus tier gating through `resolveTier`.
5. `feat(ui)` and `feat(web)`: `RivalDossier` panel inside the rival row, behind `NEXT_PUBLIC_FEATURE_RIVAL_DOSSIER`. New i18n keys in every locale.
6. `feat(web)`: `POST /api/frank/dossier` with the grounding guard and KV cache.

PRs 1 and 2 need no decision from section 11 and can start now.

## 11. Decisions Pete needs to make

1. **Tier split.** Is the table in section 6 right, or should the full profile be Ultimate only?
2. **Accuracy in the copy.** Show the measured hit rate to users, or keep it internal?
3. **Privacy policy.** Add a line about derived rival profiles, yes or no?
4. **Quota.** Does a dossier plan cost one Frank query, or is it free up to the rival window?
