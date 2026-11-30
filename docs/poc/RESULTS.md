# Phase 2 proof of concept: results (2026-11-30)

Research example only. Little Dutch is not a customer; nothing was reported anywhere.
Full output: [`little-dutch/report.html`](little-dutch/report.html) (defanged URLs), raw data in `little-dutch/candidates.json`.

## What ran

| Method | Status |
|---|---|
| Lookalike domains (2,042 generated: brand × 26 TLDs, commerce/discount words, typos) → DNS NS check | ✅ tested |
| Shared newly-registered-domain feed (WhoisDS free list, 7 days, 490k names) matched for all 7 test brands | ✅ tested |
| RDAP registration date + registrar, IP network, Wayback history | ✅ tested |
| Safe page inspection (SSRF-guarded, no JS, size/time caps) + deterministic scoring + clustering | ✅ tested |
| Google organic / Shopping / Amazon / reverse image via DataForSEO | ⛔ implemented, **untested (no credentials)** |
| AI triage | ⛔ implemented, **untested (no credentials)** |

## Measurements (Little Dutch, full run)

| Metric | Value |
|---|---|
| External requests | 2,354 DNS, 112 page fetches, 33 RDAP, 33 archive.org, 2 IP-RDAP, 7 feed downloads |
| Paid search requests / AI calls / API cost | 0 / 0 / **$0** |
| Run time | 72 s (repeat run with 24 h cache: 20 s, 0 page fetches) |
| Lookalikes registered | 44 of 2,042 |
| Brand-owned/official (auto-cleared via redirect to little-dutch.com) | 11 |
| Unrelated (e.g. a US landscaping firm on littledutch.com) | 3 |
| Inactive / suspended | 3 |
| Registered, no website | 3 |
| **Unavailable from the sandbox (insufficient evidence)** | **24 (55%)** |
| NRD feed matches, 7 brands × 8 days | 3, **all false positives** (e.g. edwardoppermancpa.com for "dopper") |
| Human review time (me, 44 candidates) | ≈ 15 min, mostly on the unavailable ones |

## Hand review: what is actually interesting

No **currently active** fake webshop could be confirmed. What was found is a plausible pattern worth an operator's attention:

- **Recent lookalikes via registrars often seen in fake-shop campaigns**: `shoplittledutch.com` (2025-03), `littledutchkids.com` (2025-03), `littledutchfr.com` (2025-10), `littledutchbe.com` (2025-12) all via Gname; `littledutchbaby.com`, `littledutchoutlet.com`, `littledutchoutlet.online` via Dynadot (Oct 2025, the two "outlet" domains on the same day); `littledutcheu.com` (2025-11), `little-dutch.co.uk` (2025-11), `littledutch-eu.top` (2026-07). None showed live shop content to us.
- **Historical vs active**: the "outlet" pair now shows a parking/error page, `littledutch.co` is a closed Shopify store, `littledutch-eu.com` is a Cloudflare error page. These look like past or dormant abuse, not current threats. Little Dutch itself published a warning about fake webshops, which fits, but we could not read it (bot protection) to cross-check names.
- **Probably brand-owned, needs confirmation**: 11 domains redirect to little-dutch.com (correctly cleared). A further cluster on one Dutch hosting network (`littledutch.store/.online/.shop/.at/.ch/.es/.it`, `mylittledutch.*`) all serve expired certificates; owner unknown.
- **Correctly not accused**: littledutch.com (US landscaping), little-dutch.de (affiliate price-comparison squatter: brand-use, not a fake shop).

## Verdict

- Domain-based discovery **works, is free, and finds real lookalike registrations** with useful context (age, registrar clusters, history). It also correctly separates brand-owned and unrelated domains, which is where naive tools create false accusations.
- It is **not yet a success** against the brief: 55% of candidates could not be inspected here, and marketplace, search and copied-image discovery are unproven until DataForSEO credentials exist.
- Why so many unavailable: this sandbox only allows HTTPS through a TLS-inspecting proxy, so plain-HTTP sites and sites with broken certificates (typical for fake shops) fail. Production hosting does not have this limit, and the code already falls back to HTTP and to lenient-TLS reading there. This must be re-measured outside the sandbox.
- The NRD free feed is a sample and substring matching is noisy for short/generic names ("dopper", "fatboy", "loop"); needs word-boundary rules and probably the paid CT search (Merklemap) instead.

## Next steps to finish validating discovery (before Phase 3)

1. Get a DataForSEO account ($1 trial covers ~500 live SERPs) and run Google NL/BE, Shopping, Amazon.nl/.de and search-by-image for Little Dutch + 2 other brands.
2. Re-run domain inspection from a normal network (your Mac or a cheap VPS) to measure the real "unavailable" rate.
3. Add screenshot capture for the review queue (isolated headless browser or urlscan private scans).
4. Cache permutation NS checks per day (repeat runs still spend ~2k DNS queries).

## Search discovery run (DataForSEO, 2026-11-30, hand-reviewed)

10 paid requests, ≈ $0.011, 5 min. 251 search hits, 200 marketplace/Shopping listings, 35 web pages inspected.

**Hand review of the 5 sites the rules flagged:**
- **wehkampoutlet.com: likely fake shop.** Registered 2026-07-05 via EU Technology (HK) Limited, Cloudflare, WooCommerce, "Sale Bij Lots Of Little Dutch". Impersonates the retailer Wehkamp as well as selling Little Dutch.
- **babyglunder.com: likely fake shop.** Registered 2026-01-08 via West263 International (China), Cloudflare, "Sale Little Dutch … Met Hoge Kortingen".
- Both use the same unusual WordPress asset path (`/modeqaf/product_images/…`), so they are very likely **one operator / one shop kit**. That is a useful cluster signal to add to `cluster.ts`.
- heutink.nl flagged "suspected_impersonation" (score 15): **false positive**. Heutink is an established educational supplier; its shop markers are JS-rendered so the rule missed them.
- 21 "potential legitimate reseller" (prenatal, intertoys, baby-dump, babyplanet, boozt, dreambaby, …): correct.

Not yet confirmed: whether these shops take payment or deliver. No test purchase, no complaint (no authorization for this brand).

**Takeaways:** Google brand + "sale/outlet" queries do surface fake shops that domain lookalike checks can never find (neither domain contains the brand). Precision on the review queue: 2 likely fakes out of 5 flagged; resellers were classified correctly. Next: add the shared-asset-path fingerprint to clustering, and recognise known retailers so they leave the queue.
