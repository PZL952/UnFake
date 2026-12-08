# Public website (NL + EN)

Rebuilt 2026-12-08. One codebase, two languages: Dutch at the existing URLs (default), English under `/en`.

## Structure
- `src/site/i18n.ts`: locales, page keys, localized paths (`pathFor`), hreflang alternates, request tags.
- `src/site/content/*.ts`: all copy, one `nl` and one `en` object per file with the same type. Edit copy here.
- `src/site/components/*`: shared layout and page components; `app/(site)` (NL) and `app/(en)/en` (EN) only hold
  thin page files that pass a locale.
- Root layouts: `app/(site)/layout.tsx` (`<html lang="nl">`), `app/(en)/layout.tsx` (`lang="en"`),
  `app/(app)/layout.tsx` (ops, portal, login, account; unchanged pages, never indexed). `app/global-not-found.tsx`
  serves the 404 (experimental `globalNotFound` flag in `next.config.ts`).
- Plan texts: `src/lib/site.ts` (`PLANS`, `ENTERPRISE`), both languages side by side. Prices stay in the data but are
  **not shown on the site** (owner's decision 2026-12-08): the packages section lists what differs per package, and
  the price follows the free scan.
- Language switcher: links to the same page in the other language and sets the `unfake_lang` cookie. Only `/` reads
  it (in `proxy.ts`): a visitor who chose English goes to `/en`. No IP or browser-language redirects.
- SEO: unique title/description, canonical, hreflang (`nl-NL`, `en`, `x-default` = Dutch), Open Graph per page,
  sitemap with alternates, JSON-LD (Organization, FAQPage, BreadcrumbList). **Pages stay `noindex` until launch**
  (`src/site/metadata.ts`); private routes are disallowed in `robots.ts` and carry `noindex, nofollow`.

## Forms
Free scan (`/gratis-scan`, `/en/free-scan`) and contact/demo (`/contact`, `/en/contact`) post to
`src/site/actions.ts`, which stores a row in `scan_requests` (same table, rate limit and honeypot as before; never
starts a scan, never mails the visitor). Request type and language are put in front of the message (`[EN]`,
`[Demo]`, `[Contact]`) so no migration was needed; the ops mail names both. `NEXT_PUBLIC_BOOKING_URL`, when set,
adds a "book a call" link on the contact page.

## Capability check behind the copy (2026-12-08)
Only channels that run in the scan today are listed (`src/discovery/sources/search.ts`, `pipeline.ts`):
- Official API: Meta Ad Library (Facebook, Instagram ads), token in Vercel.
- Data provider (DataForSEO): Google organic NL/BE (+DE/FR/EN per brand), Google Shopping, Google search by image,
  Amazon products, Google Ads Transparency.
- Public search results (`site:` queries, platforms never fetched): bol, AliExpress, Alibaba, DHgate, eBay, Temu,
  Etsy, Marktplaats, 2dehands, Vinted, Shein, Wish, Instagram, Facebook, TikTok.
- Public registries/scans: DNS permutations, WhoisDS new registrations, RDAP, urlscan.io search.
- Human review (`/ops`), approval and authorisation (`/portal`), complaint drafts for registrar, host, marketplace,
  platform, payment provider and fraud report (`src/ops/complaint.ts`), daily re-check of submitted cases
  (`src/ops/recheck.ts`), monthly report.
Not claimed: test purchases, guaranteed or fast removal, unlimited takedowns, SLAs, partnerships, team size,
coverage percentages, customer numbers.

## Figures on the home page (checked 2026-12-08)
- 4.7% of EU imports counterfeit, almost €99bn: OECD/EUIPO *Mapping Global Trade in Fakes 2025* (2021 data).
- 196 million counterfeit items detained in the EU in 2025, +67%: European Commission, 22 Oct 2026.
- +60% reports to Fraudehelpdesk in 2025 (101,734): Fraudehelpdesk *Terugblik 2025*.
Removed: "tot 15% omzetverlies" (no citable source) and the 2024 figure of 112 million (superseded).

## Art direction (2026-12-08)
Editorial, typography-led, evidence-style. Do not reintroduce gradients, glow, pills, uppercase eyebrows, card grids,
shadows, floating icons or mock dashboards.
- Colours: paper `#f6f5f1`, charcoal `#131514`, hairlines `#dfddd5`, muted `#5f625c` (`app/globals.css`). Green
  (`brand`) only for primary buttons, section indices and the wordmark dot. One dark section per page (process).
- Type (`src/site/fonts.ts`, OFL, self-hosted by next/font): Inter Tight for display, Inter for text, IBM Plex Mono
  (`.fmono`) for indices, sources, captions and technical labels.
- Layout: 12-column grid (`styles.ts`), `Section.tsx` = mono index + heading left, content right; hairline rules
  instead of cards; 5px button radius.
- Product images: `public/media/product/*.webp`, real portal screenshots with fictitious data (Voorbeeldmerk BV,
  `.example` domains), always captioned as such. Regenerate by seeding a local Supabase and capturing the portal.
