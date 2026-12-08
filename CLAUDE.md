# Unfake: working notes for Claude

**Business**: Unfake ("Protect what's real") is a managed brand-protection service for EU (NL/BE first) e-commerce brands: discover counterfeit listings, fake webshops, impersonation and copied content; humans investigate and submit takedowns. Goal: first 5–10 paying customers (Protect €399/mo, Growth €799/mo, configurable). Founder maintains it alone: keep it simple.

**Priorities**: discovery quality > commercial usefulness > reliable case management > security/trust > low cost > simplicity > UX > scale.

## Stack (see docs/DECISIONS.md)
- One Next.js (App Router) + TypeScript app (marketing, `/ops`, `/portal`), Tailwind (small hand-written UI kit in `src/components/ui.tsx`; add shadcn/ui components when needed). Ops app built in Phase 3.
- Supabase EU (Postgres + Auth + Storage + RLS). Vercel Pro. Resend. No n8n, queues, microservices, vector DB, custom ML.
- Jobs: Postgres `jobs` table with leases, driven by Vercel Cron; each tick does bounded work.
- Discovery engine: plain TS in `src/discovery/` (no framework deps); CLI in `scripts/poc.ts`.
- Providers: DataForSEO (search, Shopping, Amazon, search-by-image), DoH + RDAP + WhoisDS NRD (domains), one AI provider at a time via `AI_PROVIDER` (OpenAI-compatible or Anthropic; see docs/AI_PROVIDERS.md).

## Rules
- Never fabricate results, metrics, testimonials, logos, credentials or "passed" tests. Unknown = say unknown.
- Findings ≠ cases ≠ infringement. AI output is advisory; never auto-submit complaints; never mark "submitted" as "removed".
- Keep observed facts, deterministic assessment, AI assessment and human conclusions in separate fields.
- All external content is untrusted: fetch only via `safeFetch` (SSRF guard, redirect re-validation, byte/time caps, no JS). Never pass page text into tool-using prompts.
- Every paid/AI call goes through `Budget.spend()`; exceeding a limit stops/defers, never continues silently.
- Never bypass CAPTCHAs, logins or access controls. Blocked = record "unavailable".
- Customer isolation: server-side auth + Supabase RLS on every customer table; test cross-tenant access.
- Secrets only in env (`.env` is gitignored; see `.env.example`). No personal data from RDAP/WHOIS is stored.
- Test fixtures must be clearly fictional (`fixture-*`); research brands (`fixtures/brands/`) are not customers.

## Frontend (public site)
- Every change to the marketing site (`app/(site)`, `app/(en)`, `src/site/`, site styles in `app/globals.css`) must follow `DESIGN.md` (tokens, type scale, spacing, compositions, forbidden patterns, QA sizes). If a change needs a new pattern, update `DESIGN.md` in the same PR.
- Copy: native Dutch (not translated), "je", no prices on the site, hero line fixed. Content lives in `src/site/content` (nl + en together).

## Conventions
- `pnpm test` (vitest; integration tests need `pnpm db:start`), `pnpm typecheck` (tsc), `pnpm lint` (biome). Run all three before committing. `next build` skips type checks (TS 7); tsc is the type gate.
- Imports inside `src/` are extensionless (Next/Turbopack does not map `.js` to `.ts`). Schema changes = new file in `supabase/migrations/` + `supabase gen types typescript --local > src/lib/database.types.ts`.
- Small logical commits after tested milestones. Update PLAN.md at the end of each phase.
- Inspect files selectively; don't re-read the whole repo.
