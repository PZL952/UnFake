# AI provider comparison (checked 2026-11-30)

## What Unfake needs from AI
At most ~20 triage calls per brand per day, only for candidates that the deterministic rules can't settle. Each call is about 2–3k input tokens (facts + ≤6k chars of page text), up to 3 images, and a small JSON answer. The model has to:
- return schema-valid JSON every time,
- read product images (for copied-photo and counterfeit checks),
- ignore instructions hidden in scraped pages,
- say "insufficient evidence" rather than invent it.

The task is narrow classification, so frontier models don't add much here. **Cheapest model that passes our eval wins.**

## Candidates (cheapest current model per provider with image input and structured output)

| | OpenAI `gpt-6-luna` | Anthropic `claude-haiku-5-5` | Google `gemini-3.1-flash-lite` |
|---|---|---|---|
| Input / output per 1M tokens | $0.10 / $0.50 | $0.10 / $0.50 (prompts ≤100K) | $0.25 / $1.50 |
| Batch (≈50% off) | yes ($0.05 / $0.25) | yes | yes |
| Image input | yes | yes | yes |
| Structured output | JSON-schema strict | `output_config.format` (JSON schema) | JSON schema; also OpenAI-compatible endpoint |
| Positioning | cheapest GPT-6 tier | "classification, extraction, routing" | cheapest Gemini 3.x |
| Lifecycle | not published on model page | retirement not before 2027-10-07 | preview/GA churn is frequent |
| EU data | EU data residency available for eligible API projects | first-party API geo is `us`/`global`; EU via Bedrock/Vertex | EU regions via Vertex AI |
| Est. cost per brand/month (600 calls, ~2.5k in / 300 out) | ≈ $0.24 | ≈ $0.24 | ≈ $0.65 |

Sources: OpenAI model and pricing pages (developers.openai.com), Claude models overview (platform.claude.com), Gemini API pricing (ai.google.dev).

**Quality.** There is no public benchmark for "is this lookalike shop a brand-abuse candidate", and vendor benchmarks don't transfer to this task. I have not measured any of them yet because there are no keys. I won't claim one classifies better than another until we test them.

## Decision
- **Gemini is dropped for now.** It costs 2.5–3x more for the same job and has no capability we need that the other two lack.
- **OpenAI `gpt-6-luna` and Claude `claude-haiku-5-5` tie on price and on the features we need.** The choice gets made by a measured bake-off, not by reputation:
  1. Hand-label ~50 real candidates from the first DataForSEO runs (category + "actionable yes/no").
  2. Run both models once on the same 50, about $0.05 in total.
  3. Choose the model with the fewest *false accusations* (labelled benign but flagged as suspected). Use agreement on true threats as the tie-breaker, then cost.
- Until then, use whichever key you have. AI is optional: the pipeline runs without it.

## Integration (one active provider, switchable by env)
```
AI_PROVIDER=openai     AI_MODEL=gpt-6-luna        AI_API_KEY=...   # AI_BASE_URL optional
AI_PROVIDER=anthropic  AI_MODEL=claude-haiku-5-5  AI_API_KEY=...
# Gemini later, without code changes:
AI_PROVIDER=openai     AI_MODEL=gemini-3.1-flash-lite  AI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
```
`src/discovery/classify.ts` has a single `Provider` interface with two thin adapters. The OpenAI-compatible one is raw `fetch` and also covers Gemini. The Anthropic one uses the official SDK. Both are validated by the same Zod schema and share the cache key (provider + model + prompt version + input hash) and `Budget` limits. Switching providers is an env change.

## Product words (category terms)
Brands without product words get them suggested by the same provider (`src/discovery/categoryTerms.ts`): when a brand is created in ops without words, on its first scan if it still has none, and with the "Suggest product words with AI" button on the brand page. Input: title, description, headings and link labels of the official home page and two product pages (via `safeFetch`, as untrusted data), plus the brand's product names. Output: up to 8 product types with one noun each in EN/NL/DE/FR, cleaned in code (no brand names, shop words or colours). One call per brand, well under $0.001; budgeted like triage. Operator edits are never overwritten automatically. Try it on fixtures with `pnpm terms fixtures/brands/*.json`.

## Where we deliberately do NOT use AI
Query generation, URL normalization and deduplication, domain permutation, DNS/RDAP, official/brand-owned detection (redirects), parked/inactive detection, registrar clustering, prices, scoring and priority, report metrics. All of this is deterministic code, and AI only ever gives an advisory second opinion on the review queue.
