/**
 * Pipeline step for the website authenticity analysis (see authenticity.ts): picks the suspicious sites, reads the
 * official site once per scan, collects facts, matches identifiers within the scan and (optionally) against the
 * identifier store, and writes evidence onto each candidate's page facts. Bounded and free (no paid or AI calls).
 */
import {
  AUTHENTICITY_VERSION,
  authenticityEvidence,
  collectSiteFacts,
  type FetchText,
  type IdentifierMatch,
  MAX_AUTHENTICITY_SITES,
  REANALYZE_MS,
  scanMatches,
} from "./authenticity";
import { type Budget, BudgetExceeded } from "./budget";
import { mapLimit } from "./net";
import { safeFetch } from "./safeFetch";
import { visibleText } from "./shopFacts";
import { type AuthenticityFacts, extractIdentifiers, type IdentifierKind, legalLinks, SPECIFIC_KINDS } from "./siteIds";
import type { BrandProfile, Candidate } from "./types";

export interface StoredIdentifier {
  registrableDomain: string;
  role: "suspect" | "official";
  kind: IdentifierKind;
  value: string;
  sourceUrl: string;
  observedAt: string;
}

export interface AuthenticityCollection {
  /** Identifier values seen on other sites before (any brand), from the identifier store. */
  lookup: (items: { kind: IdentifierKind; value: string }[]) => Promise<IdentifierMatch[]>;
  stored: StoredIdentifier[];
}

/** Assessment categories that need no authenticity check. */
const SKIP = new Set(["official", "authorized_or_brand_owned", "no_website", "parked_or_for_sale", "inactive_or_suspended"]);
/** Minimum deterministic score before a site is analyzed (below the review threshold of 30, so evidence can lift it). */
export const AUTHENTICITY_MIN_SCORE = 20;

type WithText = Candidate & { _text?: string };

export async function runAuthenticity(
  brand: BrandProfile,
  cands: Candidate[],
  budget: Budget,
  fetchText: FetchText,
  lookup?: AuthenticityCollection["lookup"],
  log?: (m: string) => void,
): Promise<{ metrics: Record<string, number | string>; stored: StoredIdentifier[] }> {
  const metrics: Record<string, number | string> = {};
  const now = Date.now();
  const at = new Date(now).toISOString();
  const eligible = cands
    .filter((c) => c.retrieval === "retrieved" && c.page && !c.page.error && !SKIP.has(c.assessment?.category ?? "") && (c.assessment?.score ?? 0) >= AUTHENTICITY_MIN_SCORE)
    .sort((a, b) => (b.assessment?.score ?? 0) - (a.assessment?.score ?? 0))
    .slice(0, MAX_AUTHENTICITY_SITES);
  const stale = (f?: AuthenticityFacts) => !f || f.version !== AUTHENTICITY_VERSION || now - Date.parse(f.analyzedAt) > REANALYZE_MS;
  const toCollect = eligible.filter((c) => stale(c.page?.authenticity));
  const names = [brand.name, ...brand.aliases, ...brand.domainTokens];
  const label = (d: string) => d.split(".")[0] ?? d;

  // The official site, read once per scan when there is something to compare.
  const analyzed = () => cands.filter((c) => c.page?.authenticity);
  if (!toCollect.length && !analyzed().length) return { metrics, stored: [] };
  let official: { domain: string; facts: AuthenticityFacts } | undefined;
  const officialDomain = brand.officialDomains[0];
  if (officialDomain) {
    try {
      const res = await safeFetch(`https://${officialDomain}/`, budget);
      if (res.status < 400) {
        const facts = await collectSiteFacts(
          {
            domain: officialDomain,
            host: new URL(res.finalUrl).hostname,
            pageUrl: res.finalUrl,
            pageText: visibleText(res.body),
            identifiers: extractIdentifiers(res.body, res.finalUrl, res.cookieDomains),
            legalLinks: legalLinks(res.body, res.finalUrl),
            names: [...names, label(officialDomain)],
            maxLegalPages: 4,
            official: true,
          },
          budget,
          fetchText,
          at,
        );
        official = { domain: officialDomain, facts };
        metrics.officialSiteRead = `${officialDomain}: ${facts.legalPages.filter((p) => !p.error).length} legal pages, ${facts.identifiers.length} identifiers`;
      } else metrics.officialSiteRead = `${officialDomain}: http ${res.status}`;
    } catch (e) {
      if (e instanceof BudgetExceeded) throw e;
      metrics.officialSiteRead = `${officialDomain}: unavailable (${(e as Error).message.slice(0, 80)})`;
    }
  }

  let collected = 0;
  await mapLimit(toCollect, 3, async (c) => {
    const page = c.page as NonNullable<Candidate["page"]>;
    try {
      page.authenticity = await collectSiteFacts(
        {
          domain: c.registrableDomain,
          host: c.host,
          pageUrl: page.finalUrl,
          pageText: (c as WithText)._text,
          identifiers: page.identifiers ?? [],
          legalLinks: page.legalLinks ?? [],
          ips: c.domain?.a,
          names: [...names, label(c.registrableDomain)],
        },
        budget,
        fetchText,
        at,
      );
      collected++;
    } catch (e) {
      if (e instanceof BudgetExceeded) return;
      log?.(`authenticity ${c.registrableDomain}: ${(e as Error).message}`);
    }
  });
  metrics.authenticitySitesAnalyzed = collected;

  // Matching: identifiers shared within this scan, plus the identifier store (earlier scans, all brands).
  const sites = analyzed();
  const inScan = scanMatches([
    ...sites.map((c) => ({ domain: c.registrableDomain, role: "suspect" as const, ids: c.page?.authenticity?.identifiers ?? [] })),
    ...(official ? [{ domain: official.domain, role: "official" as const, ids: official.facts.identifiers }] : []),
  ]);
  let stored: IdentifierMatch[] = [];
  if (lookup) {
    const keys = new Map<string, { kind: IdentifierKind; value: string }>();
    for (const c of sites) for (const i of c.page?.authenticity?.identifiers ?? []) if (SPECIFIC_KINDS.has(i.kind)) keys.set(`${i.kind}|${i.value}`, { kind: i.kind, value: i.value });
    try {
      stored = keys.size ? await lookup([...keys.values()]) : [];
    } catch (e) {
      metrics.identifierLookupError = (e as Error).message.slice(0, 200);
    }
  }
  const seen = new Set<string>();
  const all = [...inScan, ...stored].filter((m) => {
    const k = `${m.kind}|${m.value}|${m.registrableDomain}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const byValue = new Map<string, IdentifierMatch[]>();
  for (const m of all) byValue.set(`${m.kind}|${m.value}`, [...(byValue.get(`${m.kind}|${m.value}`) ?? []), m]);

  const suspectDomains = new Set(sites.map((c) => c.registrableDomain));
  let linked = 0;
  for (const c of sites) {
    const page = c.page as NonNullable<Candidate["page"]>;
    const facts = page.authenticity as AuthenticityFacts;
    const matches = facts.identifiers.flatMap((i) => byValue.get(`${i.kind}|${i.value}`) ?? []);
    facts.evidence = authenticityEvidence(c.registrableDomain, facts, {
      brand,
      official,
      matches,
      suspectDomains,
      lang: page.lang,
      isShop: page.shopSignals.length > 0,
      at,
    });
    if (facts.evidence.some((e) => e.kind === "shared_identifiers")) linked++;
  }
  if (linked) metrics.authenticityNetworkLinks = linked;

  // Identifiers to store: sites analyzed in this scan and the official site.
  const out: StoredIdentifier[] = [];
  const fresh = new Set(toCollect.filter((c) => c.page?.authenticity?.analyzedAt === at));
  for (const c of fresh)
    for (const i of c.page?.authenticity?.identifiers ?? []) out.push({ registrableDomain: c.registrableDomain, role: "suspect", kind: i.kind, value: i.value, sourceUrl: i.source, observedAt: at });
  if (official)
    for (const i of official.facts.identifiers) out.push({ registrableDomain: official.domain, role: "official", kind: i.kind, value: i.value, sourceUrl: i.source, observedAt: at });
  return { metrics, stored: out };
}
