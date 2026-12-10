# Marketplace sweep

A per-brand, opt-in search for listings of the brand's products on large marketplaces (AliExpress, Alibaba, DHgate,
Temu, Shein, Amazon.com, eBay.com, Etsy, TikTok Shop, bol) without fetching those marketplaces.

## How it works
1. Queries: per marketplace `site:<market> "<brand>" <category term>`, plus the optional unbranded design phrase
   (ops: brand page, "Marketplace sweep") per marketplace. Sent to DataForSEO Google Images ($0.003 per query).
2. The top `MARKET_SWEEP_TOP` (20) image results per query that are on the queried marketplace are stored as findings
   with source `market_sweep` (official domains excluded).
3. AI design check (advisory, `facts.designCheck`): the thumbnail is compared with up to 2 product photos entered on
   the brand. Same design / same photo / brand visible / confidence. Not repeated within 30 days.
4. Scoring (`assessListing`): a listing that names the brand is scored as before. An unbranded listing with the same
   design goes to the watchlist (25, cross-border 28) as `suspected_copied_content`; it never reaches the review queue
   on the AI's word alone. Action normally needs the brand's registered design.

## Running
- Weekly for customer brands with the switch on (`MARKET_SWEEP_DAYS`, default 7), scheduled from the cron tick.
- "Run marketplace sweep now" on the ops brand page, for any brand (e.g. a prospect in a sales conversation).
- It runs as its own scan (one active scan per brand) with its own budget: `MARKET_SWEEP_MAX_QUERIES` (30),
  `MARKET_SWEEP_MAX_AI` (400), `MARKET_SWEEP_MAX_USD` ($0.50).
- Without a product photo on the brand there is no AI check; listings are then scored on text only.

## Trial (Secrid, 2026-12-10, from the container)
20 queries, 332 listings, all judged, 195 "same design"; 290 s; about $0.13 ($0.06 DataForSEO + $0.07 AI).
Most "same design" hits were generic pop-up card holders of other brands, and every "logo visible" verdict showed
another brand's logo. Hence watchlist only. Useful mainly as a sales/insight view and for brands with a registered design.

## Migration
`supabase/migrations/20261210150000_market_sweep.sql` (adds `brands.market_sweep`, `market_query`, `market_sweep_at`).
Without it the brand page shows "not available yet" and scheduling is skipped.
