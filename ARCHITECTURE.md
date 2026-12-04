# Architecture (discovery engine)

One Next.js app (marketing, `/ops`, `/portal`) on Supabase EU + Vercel. Scans run as rows in the `jobs` table, picked up by
Vercel Cron; each tick does bounded work. The engine itself is plain TypeScript in `src/discovery/` and is also run from
the CLI (`scripts/poc.ts`, `scripts/benchmark.ts`). Stack choices: `docs/DECISIONS.md`.

## Scan pipeline (`runDiscovery` in `src/discovery/pipeline.ts`)

| Step | What | Cost |
| --- | --- | --- |
| 1. Lookalike domains | `permutations.ts` (affixes, TLDs, typos) → DNS NS check (`sources/dns.ts`); non-delegated names are dropped | free |
| 2. New domains | WhoisDS newly-registered-domain feed, matched on the brand tokens (`sources/nrdFeed.ts`) | free |
| 3. Search | DataForSEO Google organic, Shopping, Amazon, `site:` social queries, Google Ads advertisers, Meta Ad Library, search-by-image with official photos | paid, via `Budget` |
| 4. Official accounts | social accounts linked from the official home pages (`officialSocialAccounts`) are added to the brand's own accounts | free |
| 5. Inspect | domains at their home page, search-found web pages at their URL, via `safeFetch` (SSRF guard, caps, no JS). At most `MAX_WEB_FETCHES` (40) search pages per scan, ranked by `inspectionRank`; the rest get an explicit "not inspected" assessment | free |
| 6. Domain facts | RDAP (registration date, registrar, EPP status such as `client hold`), IP network, archive snapshot | free |
| 7. Deterministic assessment | `score.ts`: category + score + signals + missing evidence per candidate; listings deduplicated by platform + product id | free |
| 8. Lane | `laneOf`: `active` (live page read, suspected), `unverified` (search data, blocked, not inspected), `historical` (no website, inactive, parked/for sale), `dismissed` (official, unrelated, duplicate) | free |
| 9. AI triage | only on the review queue (score ≥ 30), advisory, stored separately (`ai`) | AI, via `Budget` |

`metrics.funnel` records how many candidates were found, fetched, blocked/bot-checked, failed, not inspected, unassessed
(should be 0), duplicates, and the lane counts.

## Data separation

- `facts` (observed: page facts, domain facts, provenance, listing facts, `skipReason`), `assessment` (deterministic:
  category, score, signals, missing evidence, lane), `ai` (advisory), and review fields (human) are separate columns of
  `findings`. A re-scan never overwrites review fields.
- A finding is not a case and not an infringement. Reports list only findings an operator confirmed (`review_status =
  confirmed_threat`, `salesReportData.ts`); the portal shows only findings an operator shared (`visible_to_customer`).
- Registrar hold, no A record, TLS refusal and missing content are recorded as facts and put a domain in `historical` or
  `unverified`. They are never treated as proof of fraud or of removal. Lookalikes without NS records (NXDOMAIN) are
  not looked up further yet (known gap, see `PLAN.md`).

## Guards

`Budget.spend()` on every paid/AI call (per scan: 30 paid tasks, 20 AI calls, $1.10); `safeFetch` for all external pages;
bot checks and logins are never bypassed (recorded as blocked); no personal RDAP/WHOIS data is stored; RLS on every
customer table.

## Measuring quality

`pnpm benchmark` (see `docs/benchmark/BENCHMARK.md`): full scans of research brands, offline re-assessment of the same
candidates, and metrics against hand labels in `docs/benchmark/labels.json`. Benchmark domains live only there and in
tests, never in engine code.
