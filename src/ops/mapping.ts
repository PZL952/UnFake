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
  /** Absent before migration 20261210150000_market_sweep.sql. */
  market_query?: string | null;
}

/** A brand name typed as a web address ("https://merrachi.com"): the site's name ("merrachi"); otherwise undefined. */
export function nameFromWebAddress(name: string): string | undefined {
  const t = name.trim();
  if (!/^(https?:\/\/|www\.)/i.test(t) && !/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(\/.*)?$/i.test(t)) return undefined;
  const host = t.replace(/^https?:\/\//i, "").replace(/^www\./i, "").split(/[/?#]/)[0] ?? "";
  const label = host.split(".")[0] ?? "";
  return label.length >= 2 ? label.charAt(0).toUpperCase() + label.slice(1) : undefined;
}

/** Search tokens for a brand name ("Little Dutch" -> littledutch, little-dutch). */
export const defaultDomainTokens = (name: string) =>
  [name.toLowerCase().replace(/[^a-z0-9]+/g, ""), name.toLowerCase().replace(/[^a-z0-9]+/g, "-")].filter((t, i, a) => t && a.indexOf(t) === i);

export function brandProfile(b: BrandRow): BrandProfile {
  // Older brands may have their website as name: searches and lookalike domains need the plain name.
  const fromUrl = nameFromWebAddress(b.name);
  const name = fromUrl ?? b.name;
  const tokens = fromUrl ? [...new Set([...defaultDomainTokens(name), ...b.domain_tokens.filter((t) => !/^https?/.test(t))])] : b.domain_tokens;
  return BrandProfileSchema.parse({
    id: b.id,
    name,
    domainTokens: tokens,
    aliases: b.aliases,
    officialDomains: b.official_domains,
    authorizedDomains: b.authorized_domains,
    keywords: b.keywords,
    products: Array.isArray(b.products) ? b.products : [],
    countries: b.countries,
    categoryTerms: b.category_terms,
    marketQuery: b.market_query?.trim() || undefined,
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

const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

/**
 * A JSON copy that Postgres accepts: text cut in the middle of an emoji leaves half a surrogate pair, which jsonb
 * rejects ("invalid input syntax for type json"), and NUL is not allowed in jsonb text. Both are replaced.
 */
export function jsonSafe(v: object): NonNullable<Json> {
  return JSON.parse(JSON.stringify(v, (_k, x) => (typeof x === "string" ? x.replace(LONE_SURROGATE, "\uFFFD").split("\u0000").join("") : x)));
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
    facts: jsonSafe(facts),
    category: assessment?.category ?? null,
    score: assessment?.score ?? 0,
    assessment: assessment ? jsonSafe(assessment) : null,
    ai: ai ? jsonSafe(ai) : null,
  };
}

/** Reads every row of a query in pages of `pageSize` (the API caps one response at 1,000 rows; .limit() above that is ignored). */
export async function allPages<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  pageSize = 1000,
  maxRows = 20_000,
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < maxRows; from += pageSize) {
    const { data, error } = await page(from, from + pageSize - 1);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < pageSize) break;
  }
  return out;
}
