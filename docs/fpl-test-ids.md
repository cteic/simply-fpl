# FPL test IDs

This repo is public, so it holds no real FPL entry or league IDs. Keep the real
accounts you use for manual and prod testing in a local note, not here.

## Synthetic archive IDs

The season archives under `var/season-archive/` and `var/cohorts/` replace every
real entry ID with a synthetic one:

- Entries: `90000001` upwards. FPL has never issued IDs this high, so none of
  them points at a real account. Sorting by synthetic ID gives the same order
  as sorting by the real ID, so replays and backtests are unchanged.
- League: `99000001` is the archived mini-league in both seasons.

The real-to-synthetic map stays on the capturing machine, outside git. Its
default path is `var/season-archive/.id-map.json` (gitignored).
`scripts/archive-season.mjs` reads it and adds new managers to it on each
top-up.

Global / system leagues are not personal data: `314` Overall, `124` Ireland.

## Synthetic e2e fixtures (NOT real)

In `apps/web/e2e/fixtures/fpl/`: committed test data, not real accounts.

- Entries: `1` "FPL Test FC", `2` "FPL Rival FC", `1001` Seán O'Hara, `1002` Lukas Müller
- Leagues: `314` "Overall" (stands in for the global league), `1001` "Ireland", `200001` "The Office Bantz"
