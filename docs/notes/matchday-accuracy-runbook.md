# Matchday accuracy checks

## Before a live round

Run the deterministic checks on an isolated checkout. No credentials or live traffic are needed.

```sh
node --test scripts/compare-matchday-snapshots.test.mjs
pnpm --filter @simplyfpl/fpl-client test:unit live-rank.spec.ts head-to-head.spec.ts autosubs.spec.ts bonus-points.spec.ts matchday-synthetic
```

These cover score arithmetic, captain and vice-captain, transfer hits, Triple Captain, Bench Boost, projected autosubs and revised/settled bonus. The `matchday-synthetic-*` specs add fictional cases for bench order, double gameweeks, a reassigned goal that moves a rank back, and a feed that pauses, repeats or arrives out of order. They do not prove that the deployed site is current, that live ranks are correct, or that a transfer deadline's picks were loaded correctly. The existing `scripts/measure-rank-accuracy.mjs` benchmarks the separate overall-rank model on archived snapshots.

## Compare a live or final capture

1. Use a consented test league or your own view and an agreed sample. Record official FPL first and SimplyFPL immediately after. An external site can be a third **observation**, not the authority. Observe it manually or use an authorised feed. Do not scrape, load-test or share private transfers/chat, names or entry IDs.
2. Use the same season, gameweek, league/sample and aliases on both sides. Take snapshots during a quiet interval and again after a visible change. If a known scoring change happened between observations, add `--intervening-change` before the file paths and capture a fresh pair even if it is inside 60 seconds. Compare net gameweek points (after hits), season points, and the same Classic league table's rank, not overall rank or a single-gameweek sort. Preserve tied ranks.
3. For each file mark the state `live`, `stale`, or `final` only if that source actually shows it. Mark `complete` false if any agreed sample member or metric was missing or if pagination/access prevented verifying membership. Do not fill blanks with zero. Keep the source and known source timestamp privately and outside the repo. Use the optional `scoringRevision` alias only for a comparable upstream scoring revision. Use the same alias for the same revision, not a local poll ID, and omit it when unknown.
4. Save both files outside the repo with the following shape. Use matching aliases unrelated to account IDs or names. This is a fictional example:

```json
{
  "season": "2026-27",
  "gameweek": 17,
  "scope": "consented-classic-sample",
  "phase": "live",
  "complete": true,
  "observedAt": "2026-12-26T17:00:00Z",
  "scoringRevision": "rev-a",
  "entries": [{ "id": "entry-a", "eventPoints": 32, "totalPoints": 942, "rank": 3 }]
}
```

```sh
node scripts/compare-matchday-snapshots.mjs /path/to/official.json /path/to/simplyfpl.json
```

Exit 0 = identical observed fields. Exit 1 = comparable pair with differences; inspect the JSON and re-check stable data before filing a live discrepancy. Exit 2 = invalid or inconclusive, including different revisions, a revision recorded on only one side, or a known intervening change. When neither capture has a revision, the script can compare the displayed numbers but cannot confirm the source revision. The 60-second limit is observer skew, not a guarantee of upstream freshness, common revision or pitch-to-screen latency. A live match is not final parity.

## Where to spend the manual checks

- **Holiday rounds:** use a quiet interval, a simultaneous-kick-off window, a correction and a finalised round. Hand-check a goal/captain swing, bonus changing, double-gameweek bench eligibility, and tie/near-tie. Note the managed league's exact rank as shown without deriving it from the test sample. Capture official and app scores after both are final. For launch, aim for exact final parity over three eligible rounds before claiming accuracy.
- **January:** separate a club announcement, first appearance in FPL, and actual eligibility in locked picks. Check a new player, a player changing Premier League clubs, and a loan return; check club limits, deadline rollover, Wildcard and Free Hit. Don't infer eligibility from news.
- **Local burst:** replay synthetic concurrent events and reversals through the local app only. Confirm that duplicate or out-of-order input does not create double points or two headlines, and that recovery after a paused feed is visible. The comparator does not generate traffic.
- **Triage:** use subject-free bug reports (gameweek, observation times, metric, expected/observed, provisional/final, and a synthetic reproduction). Classify source timing, arithmetic, missing inputs and real final mismatches separately. Treat user identities and screen captures as private.
