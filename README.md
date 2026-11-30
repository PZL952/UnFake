# Unfake

AI-assisted, human-managed brand protection. This repo contains the discovery engine (Phase 2) and the internal ops app (Phase 3: Next.js + Supabase). See `PLAN.md` for status.

## Setup
Requires Node 22+ and pnpm.

```bash
pnpm install
cp .env.example .env   # optional: add DataForSEO / AI keys; without them those steps are skipped
pnpm test && pnpm typecheck && pnpm lint
```

## Run the ops app locally
Needs Docker for the local Supabase stack.
```bash
pnpm db:start                      # local Supabase (Postgres, Auth, Storage); applies supabase/migrations
cp .env.example .env.local         # fill NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY + SUPABASE_SECRET_KEY from `pnpm exec supabase status`
set -a; . ./.env.local; set +a
pnpm ops:add-staff you@example.com 'a-long-password'   # create an operator login
pnpm dev                           # http://localhost:3000/ops
pnpm worker                        # job runner (scans); production uses Vercel Cron -> /api/cron/tick
```
`pnpm test` also runs the customer-isolation tests in `tests/integration/` when the local stack is up (skipped otherwise).

What the ops app does: prospects (manual + CSV import, deduped on website) → brands → scans (queued as jobs, run by the worker, budget-capped) → findings review (facts / rule assessment / AI / your conclusion kept apart) → cases with evidence (uploads + automatic HTML capture with SHA-256), customer authorization, customer approval, complaint drafts (sent by hand, then recorded), re-check before "removed". Prospect report per scan at `/ops/scans/<id>/report`.

## Run the discovery PoC
```bash
pnpm poc --brand little-dutch            # domains + feed + inspection (+ search/AI if keys set)
pnpm poc --brand little-dutch --reinspect  # ignore the 24 h inspection cache
pnpm poc --nrd-only little-dutch,dopper,secrid --nrd-days 7   # cheap shared-feed match
```
Brand profiles live in `fixtures/brands/*.json` (research examples, not customers). Output goes to `poc-output/<brand>/` (`report.html`, `candidates.json`, `metrics.json`). Budgets default to the pilot limits in `src/discovery/budget.ts` (30 paid requests, 20 AI calls, ~$1 per run); calls beyond a limit are refused.

The PoC never contacts platforms, registrars or hosts with complaints.

Behind an HTTPS proxy with a custom CA, run with `NODE_EXTRA_CA_CERTS=<ca.pem>`.

## Layout
```
app/                Next.js App Router: /ops (operators), /portal (placeholder), /api/cron/tick
src/discovery/      engine: pipeline, permutations, sources (dns, rdap, nrdFeed, search), safeFetch, inspect, score, cluster, classify, report, budget
src/ops/            job runner, case status rules, complaint drafts, CSV import, DB mapping
src/lib/            Supabase clients (user/RLS and service), auth guard, generated DB types
supabase/           config + SQL migrations (schema, RLS, jobs queue, storage policies)
scripts/            poc.ts (CLI), worker.ts (local job runner), add-staff.ts
tests/              vitest unit tests + integration/ (RLS isolation, needs local stack); fictional fixtures only
docs/DECISIONS.md   provider research, stack, costs, credentials
docs/poc/           PoC results and the Little Dutch report
```

## Deployment
Not deployed yet. Target: Vercel Pro + Supabase (EU, Frankfurt) + Resend. Steps (Phase 5 will verify them): create the Supabase project, `supabase link` + `supabase db push`, set the env vars from `.env.example` in Vercel, deploy; `vercel.json` schedules the cron tick every 5 minutes. `maxDuration` of the tick is 800 s (needs Vercel Pro fluid compute) because a scan with search takes ~5 minutes.
