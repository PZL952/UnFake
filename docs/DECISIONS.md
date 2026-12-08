# Phase 1: research and technical decisions

Checked 2026-11-30 against official pricing/docs pages. Prices change: re-check before committing spend.

## Competitor workflows (public websites only)

| Company | Positioning | Takeaway for Unfake |
|---|---|---|
| Bustem | "Find, approve, remove: done for you"; free brand scan; marketplaces, clone stores, social, DMCA | Closest model to ours: managed service + customer approves. Free scan as lead magnet is standard. |
| Red Points | Platform + expert services; domains, impersonation, gray market, test purchases | Enterprise breadth; we win on focus (NL/BE), price and human attention. |
| MarqVision | AI platform, 1,500+ platforms, plans "from $99/month" | Self-serve SaaS pressure on price; our edge must be managed service and local enforcement know-how. |
| Brandsolo (NL) | Scam websites, counterfeit webshops, marketplaces; partner of Thuiswinkel "Scam Protectie" | Direct local competitor with the same NL fake-webshop angle. Differentiate on transparency of evidence and price. |
| Onsist | Brand + content (creator/leak) protection | Content takedown focus; not our initial segment. |

## Discovery sources

| Source | Coverage | Cost | Commercial use / limits | Decision |
|---|---|---|---|---|
| Lookalike generation + DNS-over-HTTPS (dns.google) | Registered lookalike domains on ~26 TLDs | Free | Public resolver; be polite (≈2.4k queries/brand/run) | **Use now** (PoC, tested) |
| RDAP via IANA bootstrap | Registration date + registrar for most gTLDs and .nl/.fr/.uk/.pl | Free | Some ccTLDs (.be, .de, .ch, .at, .es, .it) give no RDAP data | **Use now** (tested) |
| WhoisDS newly-registered domains (free list) | ~70k names/day sample, includes .nl; ≈7 days retrievable | Free; full feeds paid | Check WhoisDS terms before commercial use | **Use now** as shared cross-brand stream (tested) |
| crt.sh (Certificate Transparency) | Exact-domain lookups work; **substring search now returns nothing** | Free | Rate-limited (429s), flaky | Exact lookups only. Not a discovery source any more. |
| Merklemap (CT search, Paris) | Substring search over all CT logs | €49/month incl. 100k requests | Commercial API | **Add after first paying customer**: shared across all brands, best fake-shop early warning |
| Wayback availability API | Historical snapshots per domain | Free | Snapshot pages themselves were unreachable from the sandbox | **Use now** for "historical vs active" context (tested) |
| urlscan.io | Existing public scans, screenshots | Free account / paid | Anonymous search refuses wildcards; no hits for Little Dutch lookalikes | Later, for evidence screenshots (private scans) |
| DataForSEO SERP | Google organic (NL/BE), Bing, Google "search by image" | $0.0006/SERP standard queue, $0.002 live | Pay-as-you-go, $50 min top-up, **$1 free trial** | **Primary search provider** (implemented, untested: no key) |
| DataForSEO Merchant | Google Shopping ($0.001/SERP of 40), Amazon products ($0.0015/SERP) incl. amazon.nl/.de/.com.be | as listed | Async task queue (fits DB job table) | **Primary marketplace provider** (implemented, untested) |
| SerpApi | Google, Google Lens, many engines | Free 250/mo; $25 for 1k ($0.025/search) | ~40x DataForSEO per query | Fallback / Google Lens checks only |
| Google Cloud Vision Web Detection | fullMatchingImages / partialMatchingImages / pagesWithMatchingImages per image | First 1,000 images/month free, then $3.50 per 1,000 (pricing page checked 2026-12-08) | Needs a Google Cloud project with billing enabled | **Not adopted yet**: candidate second image source (exact-match lists); compare on the image benchmark only after approval |
| Meta SSCD / OpenCV SIFT+RANSAC | Learned copy descriptor / local-feature geometric verification | Free code (SSCD code MIT; licence of the pretrained weights not stated in the README) | PyTorch/OpenCV = a separate service; no GPU on Vercel | **Not needed now**: hashes reach 99.2% precision / 91.2% recall on the image benchmark (`docs/benchmark/IMAGE_EVAL.md`); revisit only if real-world misses show heavy edits |
| bol.com Marketing Catalog API | bol catalog | Free | Requires bol **affiliate** account; terms are for affiliate marketing | **Do not use** for monitoring without bol's permission. Use `site:bol.com` search via DataForSEO instead. |
| Amazon PA-API | Amazon catalog | Free | Associates-only, usage-tied terms | Not suitable; use DataForSEO Amazon. |

## Stack

| Decision | Choice | Alternatives considered | Why / limits |
|---|---|---|---|
| App | One Next.js (App Router) + TypeScript app: marketing, ops portal, customer portal as route groups | Separate SPA + API | One deploy, shared components. Discovery engine is plain TS modules (`src/discovery`) callable from jobs. |
| UI | Tailwind + shadcn/ui | — | As suggested; fine. |
| DB/Auth/Storage | Supabase (EU region, Frankfurt) with RLS | Neon + Clerk + S3 | One managed service for Postgres, auth, private evidence storage, RLS. Free tier pauses after 1 week idle → **Pro $25/mo** for production. |
| Hosting | Vercel **Pro** ($20/mo) | Hetzner VPS + Coolify (~€6/mo) | Hobby plan is for non-commercial use, so not allowed for Unfake. VPS is cheaper but adds ops; revisit if Vercel limits bite. |
| Jobs / scheduling | Postgres `jobs` table + `FOR UPDATE SKIP LOCKED` lease, driven by Vercel Cron every few minutes; each tick does bounded work (< 60 s). DataForSEO standard-queue task ids stored and collected on later ticks. | n8n, Inngest, Trigger.dev, queues | No extra service. Handles retries, duplicate prevention (lease), recovery (expired lease), per-brand budgets. |
| AI | One active provider chosen by env: OpenAI `gpt-6-luna` or Claude `claude-haiku-5-5` (tied at $0.10/$0.50 per 1M); final pick by a 50-sample bake-off. Gemini Flash-Lite dropped (2.5–3x pricier). See `docs/AI_PROVIDERS.md`. | Fine-tuning, vector DB, multiple providers at once | ≈ $0.25 per brand per month. AI is advisory and optional. |
| Email | Resend free tier (100/day) | Postmark | Enough for invites + reports. |
| Not used | Microservices, k8s, n8n, vector DB, MCP, message broker, custom ML | — | No MVP requirement. |

## Cost estimate (validate in pilot; not achieved yet)

Fixed: Vercel Pro $20 + Supabase Pro $25 ≈ **$45/month** total, plus optional Merklemap €49 once there are paying customers.

Variable per brand per month at pilot limits (30 searches + 20 AI calls per day):

| Item | Estimate |
|---|---|
| Google organic, 900 SERPs (standard queue) | $0.54 (live mode: $1.80) |
| Shopping + Amazon, ~10/day | $0.30–0.45 |
| Reverse image, 20 images/week | $0.05 |
| AI triage, 600 calls × ~$0.0004 | ~$0.25 |
| DNS / RDAP / NRD feed / archive | $0 |
| **Total** | **≈ $1–3 per brand per month** |

That is well below the €30–50 target, so the real constraint is **operator review time**, not API cost.

## Credentials and prerequisites needed from you

1. **DataForSEO** account (free signup, $1 trial credit; later $50 minimum top-up) → `DATAFORSEO_LOGIN`, `DATAFORSEO_PASSWORD`.
2. Optional **SerpApi** free account (250 searches/month) → `SERPAPI_KEY`.
3. **AI API key** for OpenAI or Anthropic (ideally both for the one-off bake-off, ~$0.05) → `AI_PROVIDER`, `AI_MODEL`, `AI_API_KEY`.
4. Phase 3: Supabase project (EU region), Vercel account, Resend account + sending domain, a company domain (e.g. for the website).
5. Business/legal: verified official domains and authorization letters from real customers before any enforcement.
