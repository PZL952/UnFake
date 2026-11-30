import { type BrandProfile, BrandProfileSchema, type Candidate } from "../discovery/types";
import type { Json } from "../lib/database.types";

export interface BrandRow {
  id: string;
  name: string;
  domain_tokens: string[];
  aliases: string[];
  official_domains: string[];
  authorized_domains: string[];
  keywords: string[];
  category_terms: string[];
  countries: string[];
  products: Json;
}

export function brandProfile(b: BrandRow): BrandProfile {
  return BrandProfileSchema.parse({
    id: b.id,
    name: b.name,
    domainTokens: b.domain_tokens,
    aliases: b.aliases,
    officialDomains: b.official_domains,
    authorizedDomains: b.authorized_domains,
    keywords: b.keywords,
    products: Array.isArray(b.products) ? b.products : [],
    countries: b.countries,
    categoryTerms: b.category_terms,
  });
}

export interface FindingRow {
  candidate_key: string;
  url: string;
  normalized_url: string;
  registrable_domain: string;
  first_seen: string;
  last_seen: string;
  retrieval: string;
  inspected_at: string | null;
  facts: Json;
  assessment: Json | null;
  ai: Json | null;
}

/** Observed facts are stored in `facts`; deterministic and AI assessments in their own columns. */
export function candidateFromFinding(f: FindingRow, brandId: string): Candidate {
  const facts = (f.facts ?? {}) as Partial<Candidate>;
  return {
    ...facts,
    id: f.candidate_key,
    brandId,
    url: f.url,
    normalizedUrl: f.normalized_url,
    host: facts.host ?? new URL(f.normalized_url).hostname,
    registrableDomain: f.registrable_domain,
    firstSeen: f.first_seen,
    lastSeen: f.last_seen,
    provenance: facts.provenance ?? [],
    retrieval: f.retrieval as Candidate["retrieval"],
    inspectedAt: f.inspected_at ?? undefined,
    assessment: (f.assessment ?? undefined) as Candidate["assessment"],
    ai: f.ai ?? undefined,
  };
}

export function findingFromCandidate(c: Candidate, ids: { orgId: string; brandId: string; scanId: string }) {
  const { assessment, ai, id: _id, brandId: _b, ...facts } = c;
  return {
    org_id: ids.orgId,
    brand_id: ids.brandId,
    candidate_key: c.id,
    url: c.url,
    normalized_url: c.normalizedUrl,
    registrable_domain: c.registrableDomain,
    sources: [...new Set(c.provenance.map((p) => p.source as string))],
    first_seen: c.firstSeen,
    last_seen: c.lastSeen,
    last_scan_id: ids.scanId,
    retrieval: c.retrieval,
    inspected_at: c.inspectedAt ?? null,
    facts: JSON.parse(JSON.stringify(facts)) as NonNullable<Json>,
    category: assessment?.category ?? null,
    score: assessment?.score ?? 0,
    assessment: (assessment ?? null) as Json,
    ai: (ai ?? null) as Json,
  };
}
