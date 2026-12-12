# RFC 009: Match-day rivalry (sweat list and live win probability)

Status: Draft
Author: Pete
Last updated: 2026-12-08
Workstream slug: `match-day-rivalry`
Depends on: RFC 001 (live fan-out, supplies every live tick); RFC 002 (rivals view); RFC 007 (push, supplies the senders and `player-events`).

## 1. Problem statement

On a match day a manager asks two questions about a rival. "Am I going to beat Dave this week?" and "what needs to happen for me to pass him?"

The app shows the points gap. It does not say what closes the gap or how likely that is. The manager works it out by hand, player by player. That sum is the product.

Two surfaces share one engine, so they ship as one RFC:

- **Sweat list.** The exact events that swing the match-up: "Saka goal: you go ahead."
- **Win probability.** One number per rival that moves with every goal: "62% to win the week."

## 2. Current state

- `compute-live-battle.ts` scores your live gains and losses against the **field average**, not against a named rival.
- `compute-differentials.ts` returns `theirsOnly`, `yoursOnly` and the captaincy difference for a pair of managers.
- `packages/fpl-client` already has autosubs, bonus-point projection, a what-if simulator and a seeded PRNG (`simulator/prng.ts`).
- `apps/worker/src/notify/` has `player-events.ts` and `league-rank-alert.ts`.
- Live data reaches clients through the `LiveGwDO` fan-out. Nothing in this RFC adds polling.

## 3. Goals / non-goals

### Goals

- A pure function that turns two squads plus live state into a gap, a sweat list and a win probability.
- The probability is **calibrated**: when it says 70%, the user wins about 7 times in 10.
- Runs on the client from data the page already holds. No new request per tick.
- One push per swing in the lead, for one nominated rival.

### Non-goals

- A per-player expected-points model of our own. Version 1 uses `ep_this` from bootstrap.
- Season-long league win probability. Later, on the same engine.
- Any real-money element.

## 4. What the user sees

Both surfaces fold into screens that exist. The win meter replaces the static points gap on the rival row and on `/h2h`. The sweat list is a section of the live battle view, switched from "vs the field" to "vs Dave".

| Surface            | Example                                                            |
| ------------------ | ------------------------------------------------------------------ |
| Win meter          | "You 58% · Dave 39% · level 3%" with a bar that animates on change |
| Gap line           | "You trail by 4. 3 of your differentials still to play, 1 of his." |
| Sweat list, yours  | "Saka (ARS v CHE, 17:30): a goal puts you ahead."                  |
| Sweat list, theirs | "Haaland, his captain: every goal costs you 8."                    |
| Push               | "Dave just passed you. Haaland goal, you now trail by 5."          |

## 5. Engine

New module `packages/fpl-client/src/head-to-head.ts`, pure, no React.

```
computeHeadToHead({ yourPicks, theirPicks, bootstrap, liveGw, fixtures, bonusMap, seed })
  -> { gap, swings: Swing[], winProbability: { you, them, draw }, remaining: { you, them } }
```

### 5.1 Gap

Live points for both squads after projected bonus and projected autosubs, using the existing `bonus-points.ts` and `autosubs.ts`. Chips apply: Triple Captain triples, Bench Boost counts the bench. Transfer hits are subtracted.

**Captain who does not play.** `applyAutosubs` swaps multipliers between the starter and the bench replacement, so a blanked captain's multiplier lands on the substitute. That is wrong under FPL rules. The engine corrects it before scoring: the captain's multiplier moves to the vice-captain if the vice-captain played, and to nobody if both blanked. Under Triple Captain the vice-captain gets the triple.

### 5.2 Swings (deterministic)

Only players with a **net multiplier difference** matter. A player both managers start cancels out. A player one manager captains and the other only starts has a net multiplier of 1.

For each such player who has not finished, emit the points value of one goal, one assist and a clean sheet for their position, times the net multiplier. Mark a swing `decisive` when it alone flips the sign of the gap. Order by kick-off time.

**Indirect effects.** A goal can move the gap through a player who did not score it. Example: both managers start a striker, and only the rival owns a defender on the other team. The striker's goal cancels out directly, but it ends the defender's clean sheet and moves the gap. The engine handles this from the defending side. Each net-multiplier player whose clean sheet is still live also gets a `concede` swing: the points lost when their team concedes, times the net multiplier. A goal by any opponent triggers it, whether or not either manager owns the scorer. The sweat list shows it as "Gabriel: a goal against Arsenal costs Dave 4."

This part has no randomness and ships first.

### 5.3 Win probability (simulation)

For each net-multiplier player, estimate remaining points:

- Not started: mean is `ep_this`.
- In play: the **remaining** mean is `ep_this` times the share of 90 minutes left. Points already scored are fixed and are added once, after the draw. Example: a player on 6 points with `ep_this` of 4 and half the match left has a remaining mean of 2, so an expected final total of 8.
- Finished: fixed.

Draw each player's remaining points from a distribution with that mean, shaped per position from last season's archive. Run 2,000 draws with the seeded PRNG. Count wins, losses and draws.

2,000 draws over at most 30 players runs in a few milliseconds, so it recomputes on each live tick in the browser. The seed is the gameweek plus both entry IDs, so the number does not jitter between ticks with no new event.

### 5.4 Push

The Worker cannot run this for every pair of managers. Version 1 lets a Pro user nominate **one nemesis**. On each `player-events` tick the Worker runs section 5.1 only (no simulation) for subscribed pairs, and sends a push when the sign of the gap flips. Cap: 4 lead-change pushes per user per gameweek.

## 6. Tiers

| Tier | Gets                                                |
| ---- | --------------------------------------------------- |
| Free | Gap line and win meter for one rival                |
| Pro  | Sweat list, win meter for every rival, nemesis push |

## 7. How we know it works

**Calibration backtest.** Archive league 99000001 gives every pair of managers for 38 gameweeks. For each pair, compute the pre-kick-off win probability from deadline picks, then compare with the real result.

- Report the Brier score (mean squared error of a probability, lower is better).
- Report a reliability table: of all predictions between 60% and 70%, how many won.
- Baselines: a flat 50%, and "higher season average wins" at 65%.

Ship gate: a better Brier score than both baselines, and no reliability bucket off by more than 10 points. Unverified today: no score exists yet.

**The archive does not hold `ep_this` at each deadline.** It keeps one bootstrap snapshot for the whole season. The backtest therefore uses a stand-in mean: each player's mean points over the previous five gameweeks, the same stand-in `packages/fpl-client/src/test/rival-archive.ts` uses for RFC 008. This calibrates the engine and the position distributions. It does not calibrate `ep_this` itself.

To close that gap, PR 2 adds a Worker cron that stores the bootstrap `ep_this` values at each deadline from now on. After eight recorded gameweeks the backtest reruns on real `ep_this`, and the ship gate applies to that run. Until then the win meter ships behind its flag only. Unverified: whether the existing live recordings already hold a bootstrap snapshot per deadline.

Unverified: whether the archive holds in-play snapshots or only final scores. If only final scores, the backtest covers pre-kick-off only, and in-play calibration waits for the R2 recordings.

**Swing correctness.** Gherkin scenarios cover the cases that are easy to get wrong: shared player, captain against non-captain, Triple Captain, a benched differential who comes on through an autosub, a blanked captain whose vice-captain played, a blanked captain and vice-captain, and a shared scorer who ends a differential defender's clean sheet.

## 8. Risks

- **`ep_this` is crude.** It ignores in-game state. The backtest decides whether it is good enough. If not, the fix is a better mean, and the engine does not change.
- **A wrong number is worse than no number.** The meter hides itself when fewer than 3 net-multiplier players remain unfinished and the gap is inside one goal. It shows "too close to call".
- **Push volume.** One nemesis and a per-gameweek cap bound it.

## 9. Follow-up PRs

1. `feat(fpl-client)`: `computeHeadToHead` with gap and swings, no simulation. Scenarios from section 7.
2. `feat(fpl-client)` and `feat(worker)`: win probability, position distributions generated from the archive, the calibration backtest as a spec that prints the Brier score, and the cron that records `ep_this` at each deadline.
3. `feat(features)` and `feat(ui)`: `useHeadToHead`, win meter in the rival row and on `/h2h`, behind `NEXT_PUBLIC_FEATURE_MATCH_DAY_RIVALRY`.
4. `feat(ui)` and `feat(web)`: sweat list inside the live battle view, with a field or rival switch.
5. `feat(worker)`: nemesis setting and the lead-change push.

PR 1 needs no decision and can start now. It does not touch any file RFC 008 touches.

## 10. Decisions Pete needs to make

1. **Free teaser.** Win meter for one rival on Free, or Pro only?
2. **Nemesis count.** One per user, or one per league?
3. **Hide rule.** Is "too close to call" the right fallback, or always show a number?
