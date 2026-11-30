# Plan

## Status (2026-11-30)
- **Phase 1 – research & decisions: done.** See `docs/DECISIONS.md`.
- **Phase 2 – discovery PoC: partly done.** Domain discovery tested on Little Dutch; search/marketplace/image + AI implemented but untested (no credentials). See `docs/poc/RESULTS.md`.
- Phases 3–5: not started. **Do not start Phase 3 until search discovery is validated with real data.**

## Next tasks (in order)
1. [needs DataForSEO creds] Run organic (NL/BE), Shopping, Amazon, `site:bol.com`, search-by-image for Little Dutch + 2 brands; measure relevance/false positives/cost.
2. [needs AI keys] Bake-off: `gpt-6-luna` vs `claude-haiku-5-5` on ~50 hand-labelled real candidates; pick fewest false accusations (docs/AI_PROVIDERS.md).
3. Re-measure page "unavailable" rate from a normal network (sandbox blocks plain HTTP and broken TLS).
4. Screenshot capture for review queue (isolated headless browser, or urlscan private scans).
5. Cache permutation registration checks daily; word-boundary matching for NRD feed (generic names are noisy).
6. Decide on Merklemap (€49/mo CT substring search) as shared fake-shop early-warning stream.
7. Then Phase 3: Next.js app skeleton, Supabase schema + RLS, jobs table, ops portal (prospects, brands, scans, findings, cases).

## Phases
1. Research & technical decisions ✅
2. Discovery PoC ⏳ (domains ✅, search/marketplace/image ⛔ creds, AI ⛔ creds)
3. Internal ops MVP: customers/brands, prospects (+CSV import of ~500), scans, findings review, cases + evidence, manual takedown workflow, basic reports
4. Commercial: marketing site, free scan form (rate limited, no auto-scan), onboarding, customer portal, reports
5. Reliability: scheduled monitoring, cost controls, security + isolation tests, E2E, deployment docs

## Acceptance criteria (from brief) – none passed yet unless marked
1 create prospect · 2 add brand/website · 3 controlled real scan · 4 real external results (domains ✅ PoC; search ⛔) · 5 store+dedupe (✅ PoC, file store) · 6 classify selected findings (deterministic ✅; AI ⛔) · 7 review threats · 8 prospect report (PoC HTML report only) · 9 convert to customer · 10 monitoring config · 11 record authorization · 12 create case · 13 upload evidence · 14 approve enforcement · 15 complaint draft · 16 record submission · 17 track progress · 18 verified outcome · 19 customer portal · 20 customer report · 21 incremental re-scan (✅ PoC: 24 h inspection cache) · 22 customer isolation

## Known blockers
- No DataForSEO / SerpApi / AI credentials.
- Dev sandbox network: HTTPS only via inspecting proxy; plain HTTP and invalid-TLS sites can't be fetched there.
- crt.sh substring search no longer returns results; official site of Little Dutch is bot-protected (can't scrape product data; customers will provide feeds/CSV).

## Untested integrations
DataForSEO (organic, Shopping, Amazon, search-by-image), SerpApi, AI adapters (OpenAI-compatible, Anthropic), lenient-TLS + plain-HTTP fetch path (production only).
