# Season archives

Raw captures of the FPL API, one directory per season. These exist because FPL
wipes a season's per-gameweek data around August, so anything not captured
before then is gone for good.

This is the canonical copy. `apps/web/public/replay/<season>/` holds a slimmed
bundle built from it for the `/replay` demo route, and drops stats the dashboard
does not render. Read from here, not from there, when you need the full stats.

| Season  | Gameweeks | State                        |
| ------- | --------: | ---------------------------- |
| 2025-26 |     38/38 | complete, season finished    |
| 2026-27 |     14/38 | in progress, top up each week |

## Capturing

```
node scripts/archive-season.mjs --season=2026-27 --league=<real league id>
```

**Nothing real about a manager reaches the repo.** The script writes every
league and entry id as a synthetic one (entries from `90000001`, the league
as `99000001`), names managers "Team <id>" / "Manager <id>", keeps only a
synthetic identity in `entry.json` and drops past seasons from `history.json`.
The real-to-synthetic map lives in `.id-map.json` next to this README. It is
gitignored and must stay on the capturing machine: a top-up without it cannot
match the managers already archived. `ARCHIVE_ID_MAP` points the script at a
map somewhere else.

Idempotent and resumable: every output file is skipped if it already exists, so
a re-run only fetches what is missing. It captures a gameweek only once FPL
marks it `finished` **and** `data_checked`, and lists the rest as `pending` in
the manifest. Re-running after each gameweek settles is the whole update path.

Two things to know before running it:

**It needs a network that can reach `fantasy.premierleague.com`.** That means a
laptop. CI, scheduled agents and sandboxed containers enforce an allowlist and
every FPL host returns `403 Host not in allowlist`.

**The User-Agent carries no contact address by default**, just the repo URL.
FPL does not ask for one, and the repo is public and MIT-licensed, so an address
hardcoded in the script would ship with it. To volunteer one:

```
ARCHIVE_CONTACT='you@example.com' node scripts/archive-season.mjs --season=2026-27
```

## What a capture holds

```
<season>/
  bootstrap-static.json        full bootstrap: players, clubs, events
  gw<N>/live.json.gz           every player's stats for that gameweek
  gw<N>/fixtures.json          fixtures with scores and goal/assist detail
  league-<id>/...              one mini-league: standings, entries, picks
  manifest.json               what was captured, when, and what is pending
```

`live.json.gz` carries the full stat set, including the expected-goals figures
and `defensive_contribution`, which the slimmed replay bundle leaves out.

## A gameweek that stays pending

A gameweek is skipped while FPL still has it open. The live one always shows as
pending, and bonus points move for a day or so after a gameweek ends, which is
why `data_checked` is the gate rather than `finished` alone. If a gameweek is
still pending days later, check the manifest: FPL occasionally leaves
`data_checked` false after a postponement.

`missingPicks` in the manifest counts league entries with no picks for a
captured gameweek. That is normal for managers who joined the league late.
