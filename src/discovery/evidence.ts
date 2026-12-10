import { hostOf, isWithinDomains, registrableDomain } from "./normalize";
import { matchesBrandToken } from "./permutations";
import { farBelowMarket } from "./priceCheck";
import { KNOWN_RETAILERS } from "./retailers";
import type { AssessmentDimensions, BrandProfile, Candidate } from "./types";

const DAY = 86_400_000;
const YEAR = 365 * DAY;

/** Fraud evidence from which a brand-titled shop counts as a suspected fake webshop (see assessDomain). */
export const FRAUD_MIN = 25;
/** Legitimacy from which a shop without fraud evidence is treated as an established business (reseller, distributor). */
export const LEGIT_MIN = 25;

const COMMERCE_LABEL = /outlet|sale|korting|uitverkoop|discount|clearance|deals|factory|official|shop|store|kopen|kaufen/;

/** Years of observed history: the registration date or the oldest public archive capture, whichever is older. NaN if neither is known. */
export function yearsOfHistory(c: Candidate, now = Date.now()): number {
  const regAt = c.domain?.registeredAt ? Date.parse(c.domain.registeredAt) : Number.NaN;
  // A known registration date wins: archive captures older than it belong to a previous owner (an expired domain
  // re-registered, a common fake-shop trick), not to the current site.
  if (!Number.isNaN(regAt)) return (now - regAt) / YEAR;
  const snap = c.domain?.archivedSnapshot?.timestamp;
  const snapAt = snap ? Date.parse(snap.replace(/^(\d{4})(\d{2})(\d{2}).*/, "$1-$2-$3")) : Number.NaN;
  return Number.isNaN(snapAt) ? Number.NaN : (now - snapAt) / YEAR;
}

/**
 * Domain facts (registration, archive history) belong to the registrable domain, not to one page: pages of the same
 * domain found separately (home page, product pages) share them, so every page is judged with the same history.
 */
export function shareDomainFacts(cands: Candidate[]): void {
  const best = new Map<string, Candidate>();
  for (const c of cands) {
    if (!c.domain) continue;
    const b = best.get(c.registrableDomain);
    const score = (x: Candidate) => (x.domain?.registeredAt ? 2 : 0) + (x.domain?.archivedSnapshot ? 1 : 0);
    if (!b || score(c) > score(b)) best.set(c.registrableDomain, c);
  }
  for (const c of cands) {
    const b = best.get(c.registrableDomain);
    if (!b?.domain || b === c) continue;
    if (!c.domain) continue;
    if (!c.domain.registeredAt && b.domain.registeredAt) c.domain.registeredAt = b.domain.registeredAt;
    if (!c.domain.archivedSnapshot && b.domain.archivedSnapshot) c.domain.archivedSnapshot = b.domain.archivedSnapshot;
  }
}

/**
 * The separate dimensions behind a web domain's assessment, from observed facts only:
 *  - brand relevance: how much the site is about this brand (name in the domain or title, mentions, official photo);
 *  - fraud evidence: observed fraud indicators only (very young domain, deceptive domain name, prices far below
 *    market, ties to another site with fraud evidence of its own, recent look-alike registration wave, anonymous
 *    contact). Using the brand name, selling it, or the word "sale" on an ordinary shop is NOT fraud evidence;
 *  - legitimacy: signs of an established, identifiable business (years of history, company or VAT number with a
 *    contact address on its own domain, the same company's sites in other countries, a multi-brand assortment, the
 *    known-retailer list). Legitimacy is not authorization;
 *  - authorization: only what the brand itself says (official, customer's authorized list, linked from its site).
 * Investigation urgency is the assessment's score; it combines these but is a priority, never a verdict.
 * Shared tracking ids and shop kits are relationships: they add fraud evidence only through a related site that has
 * fraud evidence of its own (hint "related_suspect:"), never by themselves.
 */
export function domainEvidence(c: Candidate, brand: BrandProfile, now = Date.now()): AssessmentDimensions {
  const fraudSignals: string[] = [];
  const legitimacySignals: string[] = [];
  let fraud = 0;
  let legit = 0;
  let relevance = 0;
  const d = c.registrableDomain;
  const page = c.page;
  const finalHost = page?.finalUrl ? hostOf(page.finalUrl) : null;
  const serving = finalHost ? (registrableDomain(finalHost) ?? d) : d;
  const label = (d.split(".")[0] ?? "").replace(/-/g, "");
  const tokens = brand.domainTokens.map((t) => t.replace(/-/g, ""));
  const brandNamed = matchesBrandToken(serving, brand.domainTokens) !== null || matchesBrandToken(d, brand.domainTokens) !== null;
  const exact = tokens.includes(label);
  const typo = c.provenance.some((p) => p.source === "permutation_dns" && p.detail === "typo");
  const hints = c.clusterHints ?? [];

  // Brand relevance.
  if (exact) relevance += 50;
  else if (brandNamed || typo) relevance += 40;
  const title = (page?.title ?? "").toLowerCase();
  if ([brand.name, ...brand.aliases].some((n) => n && title.includes(n.toLowerCase()))) relevance += 30;
  relevance += Math.min(20, (page?.brandMentions ?? 0) * 2);
  if (c.photoCheck?.matched) relevance += 20;

  // Authorization: what the brand says.
  const authorization: AssessmentDimensions["authorization"] = isWithinDomains(d, brand.officialDomains)
    ? "official"
    : isWithinDomains(d, brand.authorizedDomains)
      ? "authorized_list"
      : isWithinDomains(d, brand.officialLinked) || (finalHost !== null && isWithinDomains(finalHost, brand.officialDomains))
        ? "linked_by_brand"
        : "unknown";

  // Fraud evidence.
  const regAt = c.domain?.registeredAt ? Date.parse(c.domain.registeredAt) : Number.NaN;
  if (!Number.isNaN(regAt)) {
    const days = Math.round((now - regAt) / DAY);
    if (days < 30) fraud += 40;
    else if (days < 180) fraud += 30;
    else if (days < 365) fraud += 20;
    if (days < 365) fraudSignals.push(`domain registered ${days} days ago`);
  }
  if (typo) {
    fraud += 15;
    fraudSignals.push("typo variant of the brand's domain (deceptive by design)");
  }
  if (brandNamed && COMMERCE_LABEL.test(label) && !exact) {
    fraud += 10;
    fraudSignals.push(`brand name plus a sale or shop word in the domain (${label})`);
  }
  if (brandNamed && page?.discountSignals.length && page.shopSignals.length) {
    fraud += 10;
    fraudSignals.push("discount language on a brand-named shop (weak on its own: real shops run sales too)");
  }
  const cheap = farBelowMarket(page?.products);
  if (cheap.length >= 2 || (cheap.length === 1 && (page?.products?.length ?? 0) <= 2)) {
    fraud += 25;
    fraudSignals.push(`${cheap.length} product(s) far below the brand's or market price`);
  }
  for (const h of hints) {
    if (h.startsWith("related_suspect:")) {
      fraud += 25;
      fraudSignals.push(h);
    } else if (h.startsWith("campaign:")) {
      fraud += 10;
      fraudSignals.push(h);
    }
  }
  const sf = page?.shopFacts;
  if (sf?.freeMailContact) {
    fraud += 10;
    fraudSignals.push("contact address at a free mail provider");
  }

  // Legitimacy.
  if (isWithinDomains(d, KNOWN_RETAILERS)) {
    legit += 60;
    legitimacySignals.push("on the known-retailer list");
  }
  const years = yearsOfHistory(c, now);
  if (!Number.isNaN(years)) {
    if (years >= 10) legit += 35;
    else if (years >= 3) legit += 25;
    else if (years >= 1) legit += 10;
    if (years >= 1) legitimacySignals.push(`${Math.floor(years)}+ years of history (registration or public archive)`);
  }
  if (sf && (sf.kvk.length || sf.vat.length) && !sf.freeMailContact && sf.emailDomains.some((e) => isWithinDomains(e, [serving]))) {
    legit += 25;
    legitimacySignals.push(`identified business: ${sf.kvk.length ? "KvK" : "VAT"} number and a contact address on its own domain`);
  }
  for (const h of hints) {
    if (h.startsWith("sister_sites:")) {
      legit += 15;
      legitimacySignals.push(h);
    } else if (h.startsWith("brand_portfolio:")) {
      legit += 20;
      legitimacySignals.push(h);
    }
  }
  // Regional distributors: a brand-named site for a country where the brand has no localized shop of its own.
  const market = domainMarket(d, brand);
  if (brandNamed && market && brand.officialMarkets.length) {
    if (!brand.officialMarkets.includes(market)) {
      legit += 15;
      legitimacySignals.push(`the brand's site has no own shop for ${market.toUpperCase()}: a brand-named site there is typically the regional distributor`);
    } else fraudSignals.push(`the brand runs its own localized site for ${market.toUpperCase()} (a second brand-named shop there is unexpected; not scored)`);
  }
  if ((page?.otherBrandsHint ?? 0) > 0 && page?.shopSignals.length) {
    legit += 10;
    legitimacySignals.push("multi-brand assortment");
  }

  return {
    brandRelevance: Math.min(100, relevance),
    fraudEvidence: Math.min(100, fraud),
    legitimacy: Math.min(100, legit),
    authorization,
    fraudSignals,
    legitimacySignals,
  };
}

/** Generic and vanity TLDs that say nothing about a country. */
const NOT_COUNTRY_TLD = new Set(["co", "io", "ai", "me", "tv", "cc", "ws", "fm", "am", "to", "ly", "gg", "app", "is", "it"]);

/**
 * The country a domain is for, when it says so: a country-code TLD ("brand.pl", "brand.com.pl") or a two-letter
 * country suffix right after the brand name ("brandhk.com", "brand-nl.com"). Lowercase alpha-2 ("uk" for GB).
 */
export function domainMarket(d: string, brand: BrandProfile): string | undefined {
  const parts = d.toLowerCase().split(".");
  const tld = parts[parts.length - 1] ?? "";
  if (tld.length === 2 && !NOT_COUNTRY_TLD.has(tld)) return tld;
  const label = (parts[0] ?? "").replace(/-/g, "");
  for (const t of brand.domainTokens.map((x) => x.replace(/-/g, "").toLowerCase())) {
    const rest = label.startsWith(t) ? label.slice(t.length) : "";
    if (/^[a-z]{2}$/.test(rest)) return rest === "gb" ? "uk" : rest;
  }
  return undefined;
}
