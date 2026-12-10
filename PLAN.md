# Plan

## Status (2026-12-01)
- **Phase 1 – research & decisions: done.** See `docs/DECISIONS.md`.
- **Phase 2 – discovery PoC: done for domains + search.** DataForSEO search validated on Little Dutch (2 likely fake shops found that domain checks can't find). Search-by-image and AI still untested. See `docs/poc/RESULTS.md`.
- **Phase 3 – internal ops MVP: built and tested locally** (local Supabase stack + `next build` + Playwright walk-through). Not deployed: needs a Supabase project and Vercel account.
- Phases 4–5: not started.

## Premium portals (2026-12-10, branch claude/project-thread-bazvkm)
Customer portal and operations platform rebuilt on one app design system (`docs/APP_DESIGN.md`, `docs/DATA_MODEL.md`).
Customers read only `portal_*` views; approvals are append-only with an evidence version; removal needs a basis.
Deploy: run `supabase/migrations/20261210010000_premium_portals.sql` in the Supabase SQL Editor before merge; staff
fill in their profile under /ops/settings and set an account manager per customer. Demo data for local walkthroughs:
`pnpm demo:seed` (local stack only). Deferred: Slack/Teams notifications, customer self-service brand edits (now a
proposal message), PDF export of the portal report beyond print-to-PDF, SLA timers.

## Roadmap (single source; consolidated 2026-12-04 from the engine audit and the tasks below)
Priority: detection accuracy, reliability, maintainability, commercial readiness. No new features until "Now" is done.

**Done in the quality stabilization sprint (2026-12-04)**: brand's own advertiser companies and linked social accounts no
longer flagged; marketplace listings carry platform + product id and are counted once across language/mobile URLs;
platform, price and wholesale wording alone never imply infringement; broker redirects, for-sale pages and bot-check
pages classified correctly; brand-relevant pages inspected first within the 40-fetch cap; every skipped page gets an
explicit reason; every finding gets a lane (active / unverified / historical / dismissed); `pnpm benchmark`
(`docs/benchmark/BENCHMARK.md`).

**Done in the detection quality overhaul (2026-12-07, see `docs/benchmark/BENCHMARK.md`)**: discovery via public
urlscan.io scans (brand in title or hostname, IP expansion outside shared networks); search queries in NL/DE/FR/EN per
market; country/product-word permutations; official properties read from the official site (archive fallback when it
is behind a bot check); word-bounded, Unicode-folded relevance (everyday-word brand names need a product word);
availability kept separate from threat (earlier evidence from our own read, archive or urlscan kept; unreadable
look-alikes on a 20–29 watchlist instead of the queue); dotted social handles fixed; established-audience accounts and
neutral handles capped; host phishing warnings count as external warnings; listings that never name the brand dismissed;
`pnpm benchmark trace` for loss stages. Queue 200 → 129 on 9 brands, false positives 5 → 2, confirmed unchanged.

**Done in the reverse image search rework (2026-12-08, see `docs/benchmark/IMAGE_EVAL.md`)**: official product
photos read on any shop system (markup-based, sitemap, category pages; 0 → 4–7 photo searches for MountainsFlame, Secrid,
Little Dutch); every image-search hit verified (SHA-256, dHash + pHash, mirrored, crop windows, plain-background
guard) with stored verdicts; only verified copies score; side-by-side photo comparison in ops; brand-name typo
warning. Offline holdout: precision 98.4 % → 99.3 %, recall 58.7 % → 87.1 %; 40/42 hand-checked real matches the same
photo (2 colour variants of one render).

**Now (blocking a paid launch)**
1. Validate Meta Ad Library in production (`/ops/meta`): the token exists only in Vercel, never exercised from the engine.
2. Ops review queue: filter on lane (hide `historical`/`dismissed` by default). Data is stored (`assessment.lane`); UI only.
3. Lookalikes without DNS (NXDOMAIN) are dropped before RDAP, so registered-but-held domains (registrar hold) are
   invisible. Plan: RDAP only for NXDOMAIN names of the strongest permutation kinds, rate-limited, into `historical`.
4. Hand-label the holdout brands' queues after each engine change (`docs/benchmark/labels.json`).

**Next**
4b. Remaining false positives from the benchmark (`docs/benchmark/BENCHMARK.md`): shop-kit match on generic asset paths
   (`/metrics/`) on long-established retailers; LinkedIn company pages not handled as social accounts.
4c. Search recall: Little Dutch's two known fake shops were not found by search in the 2026-12-04 scans.
5. More search pages per scan or a second pass (the 40-fetch cap still defers relevant pages on big brands).
6. Name-variant generation ("by-<brand>", "<brand>-<country>" on new TLDs) measured on the benchmark first.
7. Decide on Merklemap CT (€49/mo) against a benchmark bar set in advance (after first paying customer).

**Next from the 2026-12-07 benchmark**
8. A free urlscan.io API key in Vercel (`URLSCAN_API_KEY`): higher limits; then a rendered urlscan check for watchlist
   items (blocked/unreadable look-alikes), within the cron time limit.
9. Evaluate one reverse-IP source (11 known fake shops share IPs with found ones but were not discovered).
10. Flag shared infrastructure across brands (same IP range hosting fakes of several brands).
11. Queries from the official product catalogue (product names, not only brand + category).
12. Ops: show the watchlist and the "earlier evidence" card in the queue view; lane filter (item 2).
13. Remaining false-positive patterns: other businesses whose name contains an everyday-word brand, scam-checker pages
    as pointers, photo matches on gift-card pages.

**Next from the image search rework (2026-12-08)**
14. Brands whose official site blocks us (air up): ask for 5–10 product photo URLs at onboarding (brand page field exists).
15. Google Cloud Vision Web Detection as a second image source (exact-match lists), on the image benchmark, after approval.
16. Ads: Meta Ad Library search only matches text; add searches on product names and on look-alike domains already
    found; Google Ads checks for every suspicious queue domain instead of at most 3.

**Advanced discovery plan (2026-12-10, awaiting approval)**: `docs/ADVANCED_DISCOVERY_PLAN.md` (CT watch, related-shop
fingerprints, rendered inspection, weekly marketplace sweep, eBay Browse API; GO/NO-GO per technology).
Phase 1 built: own incremental CT monitor on public static-ct-api logs (no paid CT provider, owner's decision
2026-12-10), `docs/CT_MONITOR.md`; migration 20261210120000_ct_monitor.sql before merge.

**Deferred (scope freeze)**: CT subscriptions, extra providers, adaptive AI search, major UI changes, international expansion.

## Earlier tasks (history)
1. ~~Deploy~~ ✅ 2026-12-01: Supabase EU project, Vercel Pro at unfake-vert.vercel.app, cron tick verified, live Little Dutch scan with DataForSEO search (203 hits). Slow DataForSEO tasks are carried to the next scan (`scans.pending_search`).
2. ~~Discovery quality~~ ✅ 2026-12-01: shop-kit fingerprint (unusual same-site asset directories such as `/modeqaf/`, shared by 2–8 domains → `shop_kit` hint, +15, counts as fake-shop evidence); known-retailer list (`src/discovery/retailers.ts`, exact domains, "not a fake shop" ≠ authorized); server-side markers for JS-rendered shops; resellers with domains ≥ 2 years old score ≤ 25 (out of the queue). On the Phase 2 Little Dutch data the review queue drops from 27 to 11 with all fake-shop URLs kept; on live pages wehkampoutlet.com and babyglunder.com are linked as one kit.
3. Screenshot evidence ✅ built 2026-12-01: case page button "Screenshot (urlscan)" stores the urlscan.io screenshot + rendered DOM as hashed evidence, with the urlscan result URL as independent reference (free account; `URLSCAN_API_KEY`, default visibility unlisted). ⏳ not yet run against the real urlscan API (needs the key).
3b. Findings detail ✅ 2026-12-01: products on the page (JSON-LD + product cards: name, price, was-price, discount), shop details from the page + up to 2 contact/imprint pages (KvK, VAT, mail domain + free-mail flag, payment methods, returns; no addresses/phones), price check against the brand's own price list (brand page: `name | GTIN | price`) and the market median of similar Shopping/Amazon offers from the same scan (≥3 offers). All passed to the AI; +15 score when products are ≥35% below the reference.
4. [needs AI keys] Bake-off `gpt-6-luna` vs `claude-haiku-5-5` on ~50 hand-labelled findings.
5. Phase 4 ✅ built 2026-12-01 (PR #7 site + form, PR #8 portal): Dutch marketing site, free scan form (honeypot, 3/IP/day + 30/hour, never starts a scan, leads in /ops/requests, 12-month retention), customer portal (overview, cases with complaint text + evidence + approval via `approve_case()`, shared findings, monthly report), invites via Supabase Auth, password reset. Before launch: final copy and plan contents, company details env vars, Supabase Auth Site URL + redirect URLs, custom SMTP (Resend) in Supabase for auth mail, `noindex` off.
5b. Website redesign + English site ✅ 2026-12-08 (see `docs/WEBSITE.md`): NL at existing URLs, EN under `/en`, six solution pages per language, hreflang/sitemap/JSON-LD, contact/demo form on the scan-request backend (type + language tagged in the message). Still noindex. Open: terms and conditions page (none exists), portal itself is Dutch-only, real case studies once permitted.
5b. Stolen photos, Meta ads, social media ✅ built 2026-12-01: product lines take an official photo URL (`name | GTIN | price | https://…`); up to 5 per scan go to DataForSEO Google search-by-image (pages with the photo but not the brand name and with shop markers → `suspected_copied_content`). Meta ads now keep the ad text, advertiser page, platforms and link domains (`facts.ad`), shown on the ops finding and in the portal (Ad Library link); urlscan on ad/social/marketplace findings only saves a screenshot. Instagram/Facebook/TikTok via Google `site:` queries with sale words (no logins, platforms never fetched): handle = brand → brand's own account; handle containing the brand → suspected impersonation; shops named in the snippet are inspected. ⏳ search-by-image and Meta (identity verification) not yet run live.
6. Decide on Merklemap (€49/mo) after first paying customer.

## Phases
1. Research & technical decisions ✅
2. Discovery PoC ✅ (domains ✅, search ✅, image ⏳ untested, AI ⛔ creds)
3. Internal ops MVP ✅ (local; not deployed): customers/brands, prospects (+CSV import of ~500), scans, findings review, cases + evidence, manual takedown workflow, basic reports
4. Commercial: marketing site, free scan form (rate limited, no auto-scan), onboarding, customer portal, reports
5. Reliability: scheduled monitoring, cost controls, security + isolation tests, E2E, deployment docs

## Acceptance criteria (from brief). ✅ = exercised for real (local stack, real external data where relevant); ⏳ = built, not yet exercised; ⛔ = not built
1 create prospect ✅ (form + CSV import, dedupe on website) · 2 add brand/website ✅ · 3 controlled real scan ✅ (queued job, budget-capped; Little Dutch, $0.01) · 4 real external results ✅ (DNS/RDAP/NRD/DataForSEO) · 5 store + dedupe ✅ (unique brand+URL key; review fields never overwritten by re-scans) · 6 classify selected findings ✅ deterministic / ⛔ AI (no key) · 7 review threats ✅ · 8 prospect report ✅ (HTML per scan, from stored findings) · 9 convert to customer ✅ · 10 monitoring config ✅ UI + scheduler / ⏳ not yet run on a schedule · 11 record authorization ✅ (with signed PDF upload) · 12 create case ✅ · 13 upload evidence ✅ (+ automatic HTML capture, SHA-256) · 14 approve enforcement ✅ operator records customer approval, or the customer approves in the portal (E2E tested locally) · 15 complaint draft ✅ (deterministic template) · 16 record submission ✅ (manual only) · 17 track progress ✅ (timeline) · 18 verified outcome ✅ (re-check required before "removed") · 19 customer portal ✅ (local E2E: invite → set password → approve → report) · 20 customer report ✅ monthly, from stored rows · 21 incremental re-scan ✅ (24 h inspection cache, findings upserted) · 22 customer isolation ✅ (RLS tests: 7 cases incl. storage)

## Known blockers
- AI (OpenAI) and production (Supabase EU + Vercel) are live since 2026-12-01. No urlscan or Resend key yet.
- Dev sandbox network: HTTPS only via inspecting proxy; plain HTTP and invalid-TLS sites can't be fetched there.
- crt.sh substring search no longer returns results; official site of Little Dutch is bot-protected (Cloudflare challenge; never bypassed), so official prices come from the brand's price list in ops.

## Untested integrations
DataForSEO search-by-image, SerpApi, AI adapters (OpenAI-compatible, Anthropic), lenient-TLS + plain-HTTP fetch path (production only), Vercel Cron tick and 800 s maxDuration (not deployed), Supabase production project.
