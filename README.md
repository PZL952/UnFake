# Unfake

AI-assisted, human-managed brand protection. This repo currently contains the **discovery engine proof of concept** (Phase 2). The web app (Next.js + Supabase) starts in Phase 3; see `PLAN.md`.

## Setup
Requires Node 22+ and pnpm.

```bash
pnpm install
cp .env.example .env   # optional: add DataForSEO / AI keys; without them those steps are skipped
pnpm test && pnpm typecheck && pnpm lint
```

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
src/discovery/      engine: permutations, sources (dns, rdap, nrdFeed, search), safeFetch, inspect, score, cluster, classify, report, budget
scripts/poc.ts      CLI runner
tests/              vitest unit tests (fictional fixtures only)
docs/DECISIONS.md   provider research, stack, costs, credentials
docs/poc/           PoC results and the Little Dutch report
```

## Deployment
Not deployable yet (Phase 5). Target: Vercel Pro + Supabase (EU) + Resend.
