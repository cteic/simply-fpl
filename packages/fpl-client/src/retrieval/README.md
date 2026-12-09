# Season retrieval

Retrieval over the archived FPL season. Frank's answers and the
`search_season_data` MCP tool both read it, so a figure in an answer can be
traced to the row it came from.

## Re-indexing after a gameweek

```
pnpm build:retrieval-index
```

That reads everything from the repo, rewrites
`season-index.generated.ts`, and prints the row counts. Commit the result.
Nothing else needs changing: the worker imports the artifact directly.

To check a committed index still matches its sources without rewriting it:

```
pnpm check:retrieval-index
```

Sources, all already committed:

| Source                                           | Gives                               |
| ------------------------------------------------ | ----------------------------------- |
| `apps/web/public/replay/<season>/bootstrap.json` | players, clubs, gameweek deadlines  |
| `apps/web/public/replay/<season>/gw<N>.json`     | per-gameweek player stats, fixtures |
| `var/cohorts/gw<N>/score-distribution.json`      | cohort score distributions          |

The generator reads whatever gameweek files exist, so adding `gw39.json` and
re-running is the whole update path. It is deterministic: a re-run with
unchanged inputs leaves the file byte-identical, which is why `builtAt` is
pinned to the newest gameweek's deadline rather than the clock.

A different season means a different `--season`, and a new artifact:

```
node scripts/build-retrieval-index.mjs --season=2026-27
```

## Running the eval

```
pnpm eval:retrieval
```

Prints two tables. The hand-written set in `eval/cases.ts` was used while
tuning the retriever, so it measures the retriever against the questions it was
shaped around. The second set is sampled from the archive by a fixed seed
across hundreds of players, gameweeks, clubs and cohorts that were never looked
at, and is the number to believe. The eval is model-free, so it runs in CI for
nothing.

Add a case to `eval/cases.ts` whenever a question comes back wrong. Read the
expected figure out of the archive rather than estimating it, or the eval
measures the wrong thing.

## How it works

**Chunks are rendered, not stored.** The artifact holds facts as compact
numeric rows and `chunk-text.ts` turns the handful a query selects into
sentences. Pre-rendering all ~12,800 chunk texts would cost roughly 2 MB of
committed strings; the rows cost 856 KB.

**Retrieval is keyed first, lexical second.** `parse-question.ts` resolves the
slots a question names: gameweek numbers, player ids, clubs, cohorts, and an
intent. Those select chunks directly, which is what makes a question about
gameweek 12 answer from gameweek 12. BM25 over the ~1,900 summary-level chunks
fills whatever is left. The ~11,000 player-gameweek rows are never scanned;
they are only ever reached by key.

**Nothing found means nothing returned.** A question naming a gameweek the
archive lacks, or matching nothing at all, comes back with no chunks and
`confidence: 'none'`. `ground.ts` turns that into an instruction to decline. A
confidently wrong FPL statistic is worse than no answer.

## Why there is no vector index

Measured, not assumed. See the PR that added this for the full argument. In
short: every question this archive can answer is a lookup on a key the data
already has (player, gameweek, club, cohort) or an aggregate precomputed at
build time. Embedding 12,800 chunks at 768 dimensions would cost about 39 MB of
vectors to serve 856 KB of facts, add a per-query embedding call, and discriminate
worse, because the only thing separating "Haaland gameweek 12" from "Haaland
gameweek 13" is a numeral and embeddings compress those hardest.

`Retriever` in `types.ts` is the seam. A corpus of actual prose, such as scout
reports or press conference text, would be the case for a vector backend. This
project holds none.
