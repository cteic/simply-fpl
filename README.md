# SimplyFPL

A Fantasy Premier League companion that shows your live rank, your rivals and your mini-leagues while the matches are on. Live at [simplyfpl.com](https://simplyfpl.com).

![The SimplyFPL live rank dashboard](apps/web/public/marketing/dashboard-frozen.png)

The official FPL site shows live points during a match but does not update rank until later. SimplyFPL works the rank out from live data and pushes each change to the browser as it happens.

## How the live path works

Every FPL request goes through one Cloudflare Worker. Clients never call the FPL API directly.

1. **One Durable Object per gameweek.** The client opens a WebSocket to `/live/ws?gw=N`. The Worker checks the gameweek, rate limits the address and hands the socket to the object named `gw:N`.
2. **The object polls, the clients don't.** An alarm fetches the live gameweek from FPL. The cadence follows the fixture list: 5 seconds during a match, 30 seconds while bonus points settle, 2 minutes before kick-off and 5 minutes when nothing is on.
3. **Only changes are sent.** The object diffs each payload against the last one and broadcasts the players whose stats moved. A new socket gets one full snapshot first.
4. **KV mirrors the latest payload** under `live:gw:N` for 60 seconds, so plain HTTP readers see the same data.
5. **The socket is optional.** After three failed connections the client falls back to polling every 60 seconds.

Sockets use the Durable Object hibernation API, so the object can sleep between alarms without dropping them. One object accepts up to 5,000 sockets.

## Apps

| App           | What it is                                                                     |
| ------------- | ------------------------------------------------------------------------------ |
| `apps/web`    | Next.js 16 (App Router), deployed to Cloudflare Workers through OpenNext       |
| `apps/mobile` | Expo 58 and React Native                                                       |
| `apps/worker` | Cloudflare Worker: FPL proxy, KV cache, live Durable Object and scheduled jobs |

## Packages

| Package                    | What it holds                                                 |
| -------------------------- | ------------------------------------------------------------- |
| `packages/types`           | Shared domain types. No logic                                 |
| `packages/fpl-client`      | FPL API client, live rank and price change logic. No React    |
| `packages/features`        | React hooks and business logic shared by web and mobile       |
| `packages/i18n`            | Translations and the locale loader                            |
| `packages/ui`              | Tamagui components and design tokens shared by web and mobile |
| `packages/tsconfig-config` | Shared TypeScript configs                                     |

Dependencies point one way: apps use packages, `features` uses `fpl-client`, and everything uses `types`. A package never imports from an app.

Auth and data are in Supabase with row level security on every public table. Payments go through Stripe. Secrets stay on the server. The browser bundle carries only values that are public by design, such as the Supabase URL and anon key.

## Getting started

You need Node 22.12 or later and pnpm 12.

```bash
pnpm i
pnpm build:packages

pnpm dev:worker   # Cloudflare Worker on :8787
pnpm dev:web      # Next.js on :3000
pnpm dev:mobile   # Expo dev server
```

`pnpm dev` starts all three.

## Environment variables

Copy the example files and fill in your values:

```bash
cp .env.example .env
cp apps/web/.env.example apps/web/.env.local
cp apps/mobile/.env.example apps/mobile/.env
```

The web app needs a Supabase project URL and anon key. Stripe keys and price IDs are only needed for the upgrade flow. Each example file documents the optional variables.

The Worker needs two KV namespaces. Create them and put the IDs in `apps/worker/wrangler.toml`:

```bash
wrangler kv namespace create FPL_CACHE
wrangler kv namespace create FRANK_WEEKLY_CACHE
```

Worker secrets are set with `wrangler secret put`. `apps/worker/wrangler.toml` lists them.

## Database

Migrations are the numbered SQL files in `supabase/migrations/`. The deploy workflow applies pending ones to production with `supabase db push` on every push to `main`, before the apps deploy. Never edit a migration that has been applied. Add a new one.

`pnpm check:rls` fails if a migration creates a public table without row level security.

## Tests and CI

```bash
pnpm format
pnpm lint
pnpm typecheck
pnpm test         # unit tests, Vitest
pnpm test:e2e     # Playwright
```

Behaviour is written as Gherkin `.feature` files with step definitions beside the source: 173 feature files and 224 spec files at the time of writing. FPL calls in tests go through MSW and never reach the real API.

Every pull request runs format, lint, typecheck, unit tests, the row level security check, a production dependency audit, a web build with a bundle size budget and a secret scan. A merge to `main` deploys the Worker and rolls the web app out in stages, with an automatic return to the last good version if a smoke check fails. [docs/deploy-rollout.md](./docs/deploy-rollout.md) has the detail.

## Design notes

Larger decisions are written up as RFCs in [docs/rfcs](./docs/rfcs): the live fan-out, the rivals view, the cohort engine, live rank accuracy and notifications.

## Contributing

Conventional commits with a scope: `feat(web)`, `fix(worker)`, `refactor(fpl-client)`. Branches and pull requests target `dev`. `main` is production. [CONTRIBUTING.md](./CONTRIBUTING.md) covers the rest.

## Licence

Copyright (c) 2026 Pete Watters. Licensed under the MIT License. See [LICENSE](./LICENSE).
