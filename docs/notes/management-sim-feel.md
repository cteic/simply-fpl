# Match day: a management-sim feel for SimplyFPL

Status: Draft. Author: Pete. Last updated: 2026-12-13.

## Decision

SimplyFPL stays an FPL companion. It borrows what people loved about the classic football management sims, such as Championship Manager: text that sparks the imagination, decisions with consequences, scouting, rivalries that run all season, and the pull of one more week. It copies neither that game's name, screens or fonts, nor FPL's official branding.

Most of the surfaces already exist. The work is one new surface, the match-day feed, plus three upgrades and a motion layer, all written in one voice.

## What already exists

| Feeling people loved          | Surface we already have                                    | Gap                                                      |
| ----------------------------- | ---------------------------------------------------------- | -------------------------------------------------------- |
| Text that sparks imagination  | Live rank shows goal toasts; Press writes the back pages   | Toasts vanish after 9s. No running log of the gameweek   |
| Decisions with consequences   | Deadline Day, Planner (Pro), Frank                         | No view shows what a transfer hit costs against its gain |
| Scouting and hidden gems      | Scout flags injuries, suspensions and price moves          | No list of low-ownership players in form                 |
| Rivalries that run all season | Rivals, Head to Head, Press rivalry watch                  | Each gameweek stands alone, with no running history      |
| The pull of one more week     | Press awards, Season Replay (demo, not in main navigation) | No season arc: milestones and an end-of-season story     |

## Features, ranked

| Rank | Feature             | What the user sees                                                                                       | Tier | Builds on                         |
| ---- | ------------------- | -------------------------------------------------------------------------------------------------------- | ---- | --------------------------------- |
| 1    | Match-day feed      | "62' Saka scores. Three of your rivals own him. You drop 1,204 places."                                  | Free | Goal toasts, RFC 001 live fan-out |
| 2    | A league that moves | Rows slide when points change. A badge marks the moment you pass a rival: "You overtook Dave"            | Free | League-table design, Rivals       |
| 3    | Deadline trade-offs | "Haaland is projected to add 3.1 points over three gameweeks, or −0.9 after the four-point hit."         | Pro  | Deadline Day, Planner             |
| 4    | Rivalry history     | "You lead Dave 9–6 on gameweek wins this season. He has beaten you three weeks running."                 | Pro  | Rivals, Head to Head              |
| 5    | Season arc          | A recap card after each gameweek, and milestones such as "First top-100k finish" that Press can write up | Free | Press awards                      |

Why this order:

- **The feed comes first** because Saturday at 3pm is when people open the app, and nothing competes with it. LiveFPL shows numbers, not a story. A feed line is also easy to screenshot for the group chat, which brings new users.
- **The moving league is cheap** because the compact row design is settled in [league-table-design.md](league-table-design.md). It needs animation, not new data.
- **The trade-off view sits in Pro** because the Planner already does. FPL's own expected points (`ep_next`) are typed in `packages/types/src/fpl.ts`. A forecast over three gameweeks needs a projection we do not have yet. [stats-provider-decision.md](stats-provider-decision.md) covers the options.

## Where the code goes

The live diff already exists. `diffLiveSquadEvents` in `packages/fpl-client` compares two refreshes and emits goal, assist, bonus, red card and lost clean sheet events, with captain and bench boost handled. `useLiveSquadEvents` in `packages/features` drives the goal toasts from it.

The feed adds what the toasts lack:

| Missing piece                                 | Example                            | Needs                                                          |
| --------------------------------------------- | ---------------------------------- | -------------------------------------------------------------- |
| A log that keeps every event for the gameweek | Scroll back to the 1:30pm kick-off | A hook in `packages/features` that appends instead of expiring |
| The match minute                              | "62'"                              | Fixture minutes. `FplFixture` does not type `minutes` yet      |
| Rival ownership                               | "Three of your rivals own him"     | Rival picks, which the Rivals board already loads              |
| The rank effect                               | "You drop 1,204 places"            | The live rank estimate before and after the refresh            |

Season Replay already plays back the 2025-26 season, so specs can feed real gameweeks through and assert exact lines.

## Voice

Terse, a little dramatic, numbers first. One event per line, with the minute first.

| Write                                          | Not                                                  |
| ---------------------------------------------- | ---------------------------------------------------- |
| "78' Palmer, penalty. Your captain. +12."      | "Great news! Your captain Cole Palmer just scored!"  |
| "Bonus is settling. Dave's lead is down to 4." | "The bonus points have been updated for this match." |

## Guardrails: borrow the feeling, copy nothing

| Avoid                                                                          | Do instead                                                            |
| ------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| Championship Manager's name, its green-and-grey screens, its fonts and layouts | Our own Tamagui design language. Borrow the tone, not the look        |
| Genre set pieces copied whole, such as an inbox of letters from the board      | Our own metaphors. Match-day feed, back pages and the dugout are ours |
| FPL's logo, the Premier League lion, club crests and player photos             | Text and our own graphics                                             |
| Any hint that we are official                                                  | Keep an "Unofficial. Not affiliated with the Premier League" line     |

## Motion

The motion comes from `@cteic/motion` in cteic/foundry (PRs #165 to #167, in review). Every animated surface follows the same rules:

1. A visible pause control on anything that moves for more than 5 seconds. WCAG 2.2.2 requires it.
2. A still version when the reader asks for reduced motion.
3. An off switch in Settings for seasonal effects, such as snow settling on the rank chart from 1 December to 6 January.

The moving league uses view transitions on web and Reanimated on mobile. Neither needs the foundry package, so features 1 and 2 do not wait for it.

## Out of scope

- A playable game or a match engine of our own. FPL's live data is the match.
- Mobile, until Expo has Tamagui set up (`PLAN.md`).
- Push notifications for feed lines. Pro push is a separate feature.

## Open questions

1. **Kit images.** The live pitch shows official FPL kit images through our proxy ([kit-proxy.md](../kit-proxy.md)). Kits are club property. Do we switch to generic shirts? The proxy already has that switch.
2. **"FPL" in the product name.** LiveFPL and others use the abbreviation too, but the brand risk is ours to weigh.
3. **FPL API terms of use.** Not checked for this brief.
4. **Rivalry history tier.** Pro matches Rivals, but a free teaser may convert better.

## Next step

Pick the first missing piece. The running log is the smallest: it reuses the existing events and needs no new data.
