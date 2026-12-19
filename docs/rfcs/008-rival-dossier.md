# RFC 008: Rival Dossier (scouting report on a named rival)

Status: Draft
Author: Pete
Last updated: 2026-12-08
Workstream slug: `rival-dossier`
Depends on: RFC 002 (rivals view, supplies the rival list and the screen this lives on); Frank on-demand (`apps/web/src/app/api/frank/ask/route.ts`, supplies the quota and the server-side model call); the season archive (`var/season-archive/2025-26/league-99000001`, supplies the backtest data).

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
- Every number the user sees comes from a pure function. The model picks a verdict and reasons, and returns no numbers at all.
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

fpl-client  buildRivalProfile(RivalSeasonData, bootstrap, { userHistory }) -> RivalProfile   (pure)
            predictCaptain(RivalProfile, squad, bootstrap) -> CaptainCall   (pure)

features    useRivalDossier(leagueId, rivalEntryId)                          (React Query)

web         GET  /api/rivals/dossier   auth + league membership check, returns the profile
            POST /api/frank/dossier    server-side model call, Ultimate only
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

`hitsWhenBehind` depends on who is looking. Two users can view the same rival and have been ahead of them in different weeks. `buildRivalProfile` therefore takes the viewer's own gameweek history as `userHistory`, and returns `hitsWhenBehind: null` without it. The Worker caches the rival's season data, which is the same for every viewer. The profile is computed per viewer.

### 5.2 Captain prediction

Version 1 is a rule, not a model. If `captainLoyalty` is at or above 0.6, predict the highest-owned player in the squad who is fit and has a fixture. Otherwise predict last week's captain if still owned and fit, else the squad player with the highest `ep_next`.

A rule is easy to explain in the UI and easy to beat later. Section 7 says how we know whether it is good enough.

### 5.3 Frank's plan

`POST /api/frank/dossier` mirrors `/api/frank/ask`: Supabase auth, `resolveFrankAccess`, quota reservation, then one call to the model Frank already uses.

- Input: the rival's `RivalProfile`, the `CaptainCall`, both squads with player names, next-gameweek fixtures.
- Output: structured JSON `{ verdict: 'cover' | 'attack', playerId, reasons: ReasonCode[], edgePlayerId }`. The response has no free-text field.
- A `ReasonCode` is one of a fixed list, and each code maps to one profile field. Example: `RIVAL_OWNS_YOU_DO_NOT`, `RIVAL_CAPTAIN_LIKELY`, `RIVAL_FORCED_TRANSFER`. The UI renders each reason from the profile, so every number on screen is read from its own calculated field.
- The route validates the response against that schema. It rejects an unknown reason code, a player ID that is in neither squad, and any extra field.
- A free-text note was considered and dropped. A digit check would still pass "two free transfers", which puts a number on the wrong field in words. With no free text, the model has nowhere to state a number.
- An earlier draft only checked that each number in the response appeared somewhere in the input. That check passes "2 free transfers" when the input holds 1 free transfer and 2 flagged starters. Returning no numbers removes the problem.
- Cached in KV per `(userEntryId, rivalEntryId, gw, inputHash)` until the deadline. `inputHash` covers the profile, the captain call, both squads and the next-gameweek fixtures. A changed fixture or a transfer by the user gives a new hash, so a stale plan is never served. A cache hit costs no quota.

### 5.4 Cost bound

A first build for one rival costs up to 2 calls plus one picks call per finished gameweek. Finished-gameweek picks never change, so they are stored without expiry. After the first build, each new gameweek costs 3 FPL calls per rival.

The window is 4 rivals. Whole-league mode (under 19 managers) builds lazily: a dossier is fetched when its row is opened, not on page load.

### 5.5 Authorisation

The derived profile is only for users who share a league with the rival. The server enforces that, not the client.

- The browser calls `GET /api/rivals/dossier?leagueId&rivalEntryId` on the web app, never the Worker route.
- The route requires a Supabase session and reads the caller's linked entry ID from their profile.
- It loads the league's member list (section 4.3 of RFC 010 defines the source, including mid-season joiners) and returns 403 unless both the caller's entry and the rival's entry are in it.
- `POST /api/frank/dossier` runs the same check before the model call.
- The Worker route returns raw season data only. That data is already public through the FPL API, so it carries no membership check.

An entry link is a claim, not proof, because FPL has no sign-in to check against. A user who claims an entry in a league can read dossiers for that league. This RFC accepts that limit.

## 6. Tiers

| Tier     | Gets                                                          |
| -------- | ------------------------------------------------------------- |
| Free     | Captain call for one rival per gameweek, as a teaser          |
| Pro      | Full profile and captain call for every rival                 |
| Ultimate | Frank's cover or attack plan, counted against the Frank quota |

## 7. How we know it works

The archive makes this testable before launch. This follows the RFC 006 rule: measure the thing that ships.

**Captain prediction backtest.** For every manager in archive league 99000001 and every gameweek from GW6, build the profile from earlier gameweeks only, predict the captain, compare with the real pick.

| Baseline   | Meaning                                          |
| ---------- | ------------------------------------------------ |
| Most-owned | Always predict the field's most-captained player |
| Repeat     | Predict last week's captain                      |

Ship gate: the rule beats both baselines on top-1 accuracy. The measured number goes in the UI copy ("right 7 times in 10") only if the backtest supports it. The first measured numbers are in #563.

**What the backtest can and cannot reconstruct.** The archive keeps one bootstrap snapshot for the whole season, so it does not hold what was known at each deadline. The backtest in `packages/fpl-client/src/test/rival-archive.ts` rebuilds each deadline from three sources:

| Input        | Source in the backtest                            | Gap against production                                |
| ------------ | ------------------------------------------------- | ----------------------------------------------------- |
| Ownership    | The archived field sample for the gameweek before | A sample of the field, not FPL's own ownership figure |
| `ep_next`    | Mean points over the previous five gameweeks      | A stand-in. FPL's real `ep_next` is not archived      |
| Injury flags | None. Every player counts as fit                  | The "fit" filter in section 5.2 is not exercised      |

The backtest number therefore measures the rule under stand-in inputs. It does not prove production accuracy. PR 3 also logs each live prediction and the real captain, so production accuracy is measured from the first live gameweek.

**Plan grounding check.** A spec feeds fixed profiles to the route with the model mocked. It asserts the route rejects an unknown reason code, a player ID outside both squads, and a response with an extra free-text field. A second spec changes one fixture and asserts the cache key changes. A separate ops script runs 20 real profiles through the live model and reports how many pass the guards.

## 8. Privacy

FPL publishes every manager's team, history and name through its public API. The dossier derives a behaviour summary from that data and shows it only to a user who shares a league with that manager. Section 5.5 says how the server enforces that. Nothing is stored beyond the KV cache and the prediction log in section 7, which holds entry IDs and player IDs only.

Unverified: whether a derived profile of a named person needs its own line in the privacy policy. That is Pete's call, see section 11.

## 9. Risks

- **Small sample early in a season.** Before GW6 the profile shows "not enough weeks yet" and falls back to the previous season's profile when the archive has one.
- **The rule looks silly on a contrarian manager.** `captainLoyalty` below 0.6 switches the copy from "likely" to "hard to call".
- **FPL rate limits.** Lazy builds and permanent caching of finished gameweeks keep the call count flat.

## 10. Follow-up PRs

Each PR branches off `dev`, lands under a day, and carries its own `.feature` scenarios.

1. `feat(fpl-client)`: `getEntryHistory` and `getEntryTransfers` on the client, types in `packages/types`, MSW handlers. Check the pre-deadline transfers question from section 2.
2. `feat(fpl-client)`: `buildRivalProfile` and `predictCaptain`, pure, with the archive backtest as a spec that prints accuracy against both baselines.
3. `feat(worker)` and `feat(web)`: Worker route for raw season data with permanent caching of finished gameweeks, `GET /api/rivals/dossier` with the membership check from section 5.5, and the live prediction log.
4. `feat(features)`: `useRivalDossier`, plus tier gating through `resolveTier`.
5. `feat(ui)` and `feat(web)`: `RivalDossier` panel inside the rival row, behind `NEXT_PUBLIC_FEATURE_RIVAL_DOSSIER`. New i18n keys in every locale.
6. `feat(web)`: `POST /api/frank/dossier` with the membership check, the response guards and the input-hashed KV cache.

PRs 1 and 2 need no decision from section 11 and can start now.

## 11. Decisions Pete needs to make

1. **Tier split.** Is the table in section 6 right, or should the full profile be Ultimate only?
2. **Accuracy in the copy.** Show the measured hit rate to users, or keep it internal?
3. **Privacy policy.** Add a line about derived rival profiles, yes or no?
4. **Quota.** Does a dossier plan cost one Frank query, or is it free up to the rival window?
