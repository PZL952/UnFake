# Marketplace sweep

A per-brand, opt-in search for listings of the brand's products on large marketplaces (AliExpress, Alibaba, DHgate,
Temu, Shein, Amazon.com, eBay.com, Etsy, TikTok Shop, bol) without fetching those marketplaces.

## How it works
No manual input is needed. Each sweep first builds a plan (`buildSweepPlan`, cached in the sweep scan's
`metrics.marketPlan` and shown on the ops brand page):
1. Reference photos, in this order: product photos entered on the brand (manual override), else the verified official
   photos the last full scan collected (`metrics.referencePhotos`), else a fresh small collection from the brand's
   own site (`collectOfficialPhotos`, max 6).
2. Product families: photos are grouped by the distinctive word of their product page URL (brand and generic words
   dropped); the `MARKET_SWEEP_FAMILIES` (3) largest families are kept, with up to 2 photos each.
3. Design phrases: per family the AI writes brandless English search phrases from the photos
   (`MARKET_SWEEP_PHRASES`, 2 used; brand words are stripped, 2-8 words). Reused for 30 days while the reference
   photos are unchanged. Lines in "Override design phrases" on the brand page replace the AI phrases (one per line).
4. Queries: per marketplace `site:<market> "<brand>" <category term>`, plus the design phrases on the design
   marketplaces (AliExpress, Alibaba, DHgate, Temu), ordered by phrase rank across families, at most
   `MARKET_SWEEP_DESIGN_QUERIES` (20). Duplicates are removed. A query searched in the last `MARKET_SWEEP_CACHE_DAYS`
   (6) is not paid again: its stored listings are re-used. Sent to DataForSEO Google Images ($0.003 per query).
5. The top `MARKET_SWEEP_TOP` (20) image results per query that are on the queried marketplace are stored as findings
   with source `market_sweep` (official domains excluded).
6. AI design check (advisory, `facts.designCheck`): the thumbnail is compared with the photos of the family whose
   phrase found it (branded queries: the top reference photos). Same design / same photo / brand visible /
   confidence. Not repeated within 30 days.
7. Scoring (`assessListing`): a listing that names the brand is scored as before. An unbranded listing with the same
   design goes to the watchlist (25, cross-border 28) as `suspected_copied_content`; it never reaches the review queue
   on the AI's word alone. Action normally needs the brand's registered design.

## Running
- Weekly for customer brands with the switch on (`MARKET_SWEEP_DAYS`, default 7), scheduled from the cron tick.
- "Run marketplace sweep now" on the ops brand page, for any brand (e.g. a prospect in a sales conversation).
- It runs as its own scan (one active scan per brand) with its own budget: `MARKET_SWEEP_MAX_QUERIES` (30),
  `MARKET_SWEEP_MAX_AI` (400), `MARKET_SWEEP_MAX_USD` ($0.50).
- Phrase writing costs about `MARKET_SWEEP_PHRASE_USD` ($0.001) per family and counts against the same AI budget.
- Without any official photo (none entered, none from a scan, none on the site) there is no AI check and no design
  query; listings are then scored on text only.

## Trial (Secrid, 2026-12-10, from the container)
20 queries, 332 listings, all judged, 195 "same design"; 290 s; about $0.13 ($0.06 DataForSEO + $0.07 AI).
Most "same design" hits were generic pop-up card holders of other brands, and every "logo visible" verdict showed
another brand's logo. Hence watchlist only. Useful mainly as a sales/insight view and for brands with a registered design.

## Trial without manual input (Secrid, 2026-12-10, from the container)
No photos or phrases entered, no scan photos available, so the sweep read the official site itself. Families:
slimwallet, cardprotector, miniwallet, 2 photos each; AI phrases such as "black leather pop-up cardholder" and
"slim wallet with button closure" (no brand words). 30 queries (10 branded + 20 design, the cap), 384 listings, 271
judged before the 720 s limit (113 left for the next sweep), 133 same design; 664 s; about $0.15. A second sweep
with the stored plan paid nothing: 10 queries reused from cache (165 listings). After this trial the sweep also keeps
the previous sweep's photos when no full scan ran since, instead of reading the site again.

## Migration
`supabase/migrations/20261210150000_market_sweep.sql` (adds `brands.market_sweep`, `market_query`, `market_sweep_at`).
Without it the brand page shows "not available yet" and scheduling is skipped.
