# apps/web — Next.js 15 (App Router)

The primary launch target. A thin shell that composes `packages/features` and
`packages/ui`.

## Rules

- Thin shell: routing, layouts, env config, platform-specific concerns only.
- A page component runs ~30–50 lines. Larger than that means logic belongs in
  `features` or composition belongs in `ui`.
- No fetch calls or API clients here — they live in `fpl-client`, or `features`
  if they need React.
- Apps depend on packages; packages never depend on apps.

## Supabase

- Client-side: `getSupabaseClient()` from `src/lib/supabase.ts`
- Server-side (route handlers, server components): `getSupabaseServerClient()`
  from `src/lib/supabase-server.ts`
- Admin (webhooks only, service-role key): `getSupabaseAdminClient()`
- RLS is enabled. Never bypass it outside the admin client in webhooks.

## Stripe

- Checkout: POST `/api/stripe/checkout` → Stripe → webhook updates Supabase.
- Webhook handler: `src/app/api/stripe/webhook/route.ts`
- Price IDs come from env: `STRIPE_PRICE_PRO_MONTHLY`, `STRIPE_PRICE_PRO_YEARLY`
- `STRIPE_SECRET_KEY` is server-only and must never reach the client bundle.

## Performance budgets

`lighthouserc.json` holds the Lighthouse CI budgets. `throttlingMethod` is
`devtools`, which throttles the real browser. Never set it back to `simulate`.

Under `simulate` Lighthouse does not throttle anything. It models the page from
an unthrottled trace, and both of its LCP dependency graphs take a cheap
shortcut only when the observed FCP and LCP land on the identical timestamp.
When the largest element paints one frame after the first one, the model
instead charges every route chunk to LCP as if it were render blocking. On `/`
that reported 2144-3958 ms on 8 of 20 runs of an unchanged page whose real LCP
was 426-1691 ms, so the job passed or failed on a coin toss.

The budget numbers are therefore DevTools-throttled milliseconds and do not
compare with the old `simulate` ones. Derive a new one the way the old ones
were derived: worst job median plus 20%, rounded to 50 ms. Measure at least
two jobs, and check `environment.benchmarkIndex` in each report: GitHub hands
out runners between roughly 2000 and 3600, and the slow ones matter.

LCP barely notices that spread. Two jobs at benchmarkIndex 2500 and 3500 gave
`/` medians of 1979 and 1879 ms. TBT doubles with it, 362 ms to 749 ms on the
same two jobs, because the 4x CPU throttle multiplies whatever the runner
already is. So the TBT budgets are sized for the slow runner and only catch a
large regression. Treat a TBT number as a comparison against the same runner
class, not an absolute.

## E2E

Playwright + `playwright-bdd` in `e2e/features/`, running on push to `main`.
