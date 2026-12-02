/**
 * Website authenticity analysis: compares a suspicious site with the brand's verified official site and with other
 * suspects. Deterministic: identifiers and legal-page facts are extracted by patterns (siteIds.ts), compared exactly
 * or by MinHash sketches. No AI here; the evidence lines reach the optional AI second opinion through the assessment.
 *
 * Nothing in this module is proof. Shared tracking ids, copied legal pages, missing company details or shared hosting
 * each have innocent explanations; evidence only raises or lowers the investigation priority, and every enforcement
 * step needs a human decision.
 */
import type { Budget } from "./budget";
import { BudgetExceeded } from "./budget";
import { isWithinDomains } from "./normalize";
import { extractShopFacts } from "./shopFacts";
import {
  type AuthEvidence,
  type AuthenticityFacts,
  addressCountries,
  CROSS_BORDER_PLATFORMS,
  type EvidenceStrength,
  IDENTIFIER_LABEL,
  type IdentifierKind,
  type LegalLink,
  type LegalPage,
  type LegalType,
  legalEntities,
  legalTextKeys,
  mentionedDomains,
  normalizeLegal,
  type SiteIdentifier,
  SPECIFIC_KINDS,
  sketch,
  sketchSimilarity,
} from "./siteIds";
import { resolve } from "./sources/dns";
import { peerCertificate } from "./sources/tls";
import type { BrandProfile } from "./types";

/** Bump when collection changes, so stored facts are collected again. */
export const AUTHENTICITY_VERSION = 1;
/** Sites analyzed per scan (each costs up to ~3 page fetches, 3 DNS lookups and 1 TLS handshake; all free). */
export const MAX_AUTHENTICITY_SITES = 25;
/** Stored facts older than this are collected again. */
export const REANALYZE_MS = 7 * 86_400_000;
/** A value seen on more domains than this is a platform default or template, not one operator's account. */
export const MAX_SHARED_DOMAINS = 10;
/** Shared legal-text fingerprint keys needed before two sites count as sharing a legal text. */
const MIN_LEGAL_KEYS = 3;

export type FetchText = (url: string) => Promise<{ url: string; status: number; text: string } | null>;

const LEGAL_PRIORITY: LegalType[] = ["privacy", "terms", "imprint", "returns", "cookies"];
const LEGAL_LABEL: Record<LegalType, string> = { privacy: "privacy page", cookies: "cookie page", terms: "terms page", imprint: "imprint/about page", returns: "returns page" };

/** Free-mail providers: a shared gmail.com says nothing. */
const FREE_MAIL = /^(gmail|googlemail|hotmail|outlook|live|yahoo|icloud|me|aol|gmx|mail|proton|protonmail|yandex|qq|163|126|zoho)\.[a-z.]+$/i;

export interface SiteInput {
  domain: string;
  host: string;
  pageUrl: string;
  /** Visible text of the page itself, when it was fetched in this run. */
  pageText?: string;
  identifiers: SiteIdentifier[];
  legalLinks: LegalLink[];
  /** IPv4/IPv6 addresses of the host. */
  ips?: string[];
  /** Names replaced by a placeholder before legal texts are compared (brand names, own label). */
  names: string[];
  maxLegalPages?: number;
  /** The brand's own site: domains named anywhere on it count as listed by the brand (not only on legal pages). */
  official?: boolean;
}

/** Collects the facts of one site: its legal pages, DNS (NS, MX, TXT) and TLS certificate. All passive and public. */
export async function collectSiteFacts(site: SiteInput, budget: Budget, fetchText: FetchText, at = new Date().toISOString()): Promise<AuthenticityFacts> {
  const links = LEGAL_PRIORITY.map((t) => site.legalLinks.find((l) => l.type === t)).filter((l): l is LegalLink => Boolean(l)).slice(0, site.maxLegalPages ?? 3);
  const legalPages: LegalPage[] = [];
  const legalTexts: { url: string; text: string }[] = [];
  for (const link of links) {
    try {
      const res = await fetchText(link.url);
      if (!res || res.status >= 400) {
        legalPages.push({ type: link.type, url: link.url, fetchedAt: at, status: res?.status, words: 0, sketch: [], error: res ? `http ${res.status}` : "unavailable" });
        continue;
      }
      const words = normalizeLegal(res.text, site.names);
      legalPages.push({ type: link.type, url: res.url, fetchedAt: at, status: res.status, words: words.length, sketch: sketch(words) });
      legalTexts.push({ url: res.url, text: res.text });
    } catch (e) {
      if (e instanceof BudgetExceeded) throw e;
      legalPages.push({ type: link.type, url: link.url, fetchedAt: at, words: 0, sketch: [], error: "unavailable" });
    }
  }
  const allTexts = [...(site.pageText ? [{ url: site.pageUrl, text: site.pageText }] : []), ...legalTexts];
  const shop = extractShopFacts(allTexts);
  const joined = allTexts.map((t) => t.text).join("\n");
  const ids: SiteIdentifier[] = [...site.identifiers];
  const add = (kind: IdentifierKind, value: string, source: string) => {
    if (value && !ids.some((i) => i.kind === kind && i.value === value)) ids.push({ kind, value, source });
  };
  const srcOf = (needle: string) => allTexts.find((t) => t.text.includes(needle))?.url ?? site.pageUrl;
  for (const k of shop.kvk) add("kvk", k, srcOf(k));
  for (const v of shop.vat) add("vat", v, site.pageUrl);
  const entities = legalEntities(joined);
  for (const e of entities) add("legal_entity", e, site.pageUrl);
  for (const d of shop.emailDomains) if (!FREE_MAIL.test(d) && d !== site.domain) add("email_domain", d, site.pageUrl);
  for (const p of legalPages) for (const k of legalTextKeys(p.sketch)) add("legal_text", k, p.url);
  for (const ip of (site.ips ?? []).slice(0, 4)) add("ip", ip, `dns:${site.host}`);

  // DNS: name servers, mail hosts and ownership-verification tokens (TXT). Shared tokens tie domains to one account.
  const [ns, mx, txt] = await Promise.all([
    resolve(site.domain, "NS", budget).catch(() => null),
    resolve(site.domain, "MX", budget).catch(() => null),
    resolve(site.domain, "TXT", budget).catch(() => null),
  ]);
  for (const n of (ns ?? []).slice(0, 4)) add("nameserver", n.toLowerCase().replace(/\.$/, ""), `dns:${site.domain}`);
  for (const m of (mx ?? []).slice(0, 4)) add("mail_host", (m.split(/\s+/).pop() ?? "").toLowerCase().replace(/\.$/, ""), `dns:${site.domain}`);
  for (const t of txt ?? []) {
    const s = t.replace(/^"|"$/g, "").replace(/"\s*"/g, "");
    const g = s.match(/^google-site-verification=([A-Za-z0-9_-]{20,60})$/)?.[1];
    const f = s.match(/^facebook-domain-verification=([a-z0-9]{20,40})$/)?.[1];
    if (g) add("google_site_verification", g, `dns:${site.domain}`);
    if (f) add("facebook_domain_verification", f, `dns:${site.domain}`);
  }

  const cert = await peerCertificate(site.host, budget).catch(() => undefined);
  if (cert) {
    // A certificate for many unrelated names (CDN/shared hosting) links nothing; one for a handful of names does.
    if (cert.fingerprint256 && cert.sanCount <= 10) add("cert_fingerprint", cert.fingerprint256, `tls:${site.host}`);
    for (const d of cert.domains) if (d !== site.domain && cert.sanCount <= 10) add("cert_san", d, `tls:${site.host}`);
  }

  return {
    version: AUTHENTICITY_VERSION,
    analyzedAt: at,
    legalPages,
    entities,
    kvk: shop.kvk,
    vat: shop.vat,
    emailDomains: shop.emailDomains,
    countries: addressCountries(joined),
    // Legal pages only (the home page of a reseller may name the brand's site for good reasons). The official site: all its text.
    mentionedDomains: mentionedDomains(site.official ? joined : legalTexts.map((t) => t.text).join("\n"), site.domain),
    identifiers: ids,
    cert,
    evidence: [],
  };
}

/** Another site sharing an identifier value (from this scan or from the identifier database). */
export interface IdentifierMatch {
  kind: IdentifierKind;
  value: string;
  registrableDomain: string;
  role: "suspect" | "official";
  brandId?: string;
  brandName?: string;
  /** Page the value was read from on the other site. */
  sourceUrl?: string;
}

export interface EvidenceContext {
  brand: BrandProfile;
  /** The official site's facts, when it could be read in this scan. */
  official?: { domain: string; facts: AuthenticityFacts };
  /** Matches of this site's identifiers on other domains (this site itself is excluded by the caller or here). */
  matches: IdentifierMatch[];
  /** Domains of other suspects in this scan, to tell a third-party domain from a known suspect. */
  suspectDomains: Set<string>;
  /** The page's language (html lang) and whether it shows shop markers. */
  lang?: string;
  isShop: boolean;
  at?: string;
}

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Evidence lines for one site, each with what was seen, why it matters, sources and a timestamp. */
export function authenticityEvidence(domain: string, facts: AuthenticityFacts, ctx: EvidenceContext): AuthEvidence[] {
  const at = ctx.at ?? facts.analyzedAt;
  const ev: AuthEvidence[] = [];
  const add = (kind: string, strength: EvidenceStrength, summary: string, relevance: string, sources: string[], extra: Partial<AuthEvidence> = {}) =>
    ev.push({ kind, strength, summary, relevance, sources: [...new Set(sources)].slice(0, 6), observedAt: at, ...extra });
  const official = ctx.official;
  const officialDomains = ctx.brand.officialDomains;
  const own = (kind: IdentifierKind) => facts.identifiers.filter((i) => i.kind === kind);

  if (official) {
    const of = official.facts;
    const officialSources = [official.domain, ...of.legalPages.filter((p) => !p.error).map((p) => p.url)];
    // 1. The brand's own site names this domain: most likely the brand's own or a partner's site.
    if (of.mentionedDomains.includes(domain))
      add(
        "official_lists_domain",
        "exculpatory",
        `The official site (${official.domain}) names ${domain} on its own pages`,
        "Brands list their own shops, country sites and partners in their legal and contact pages. Ask the brand to confirm before closing.",
        officialSources,
        { domains: [official.domain] },
      );

    // 2. The brand's company details on a non-official domain.
    const sameKvk = facts.kvk.filter((k) => of.kvk.includes(k));
    const sameVat = facts.vat.filter((v) => of.vat.includes(v));
    const sameEntity = facts.entities.filter((e) => of.entities.includes(e));
    if (sameKvk.length || sameVat.length || sameEntity.length)
      add(
        "claims_brand_identity",
        "strong",
        `Shows the brand's own company details: ${[...sameKvk.map((k) => `KvK ${k}`), ...sameVat.map((v) => `VAT ${v}`), ...sameEntity].join(", ")}`,
        "Impostor shops copy the real company's details to look trustworthy; a reseller states its own company. The brand may still run this site itself: confirm with the brand.",
        [facts.legalPages.find((p) => !p.error)?.url ?? domain, ...officialSources],
        { values: [...sameKvk, ...sameVat, ...sameEntity], domains: [official.domain] },
      );

    // 3. Same tracking/consent/shop ids as the official site: the brand's own site, or a copy of its HTML.
    const shared = facts.identifiers.filter(
      (i) => SPECIFIC_KINDS.has(i.kind) && !["kvk", "vat", "legal_entity", "legal_text"].includes(i.kind) && of.identifiers.some((o) => o.kind === i.kind && o.value === i.value),
    );
    if (shared.length)
      add(
        "same_ids_as_official",
        "info",
        `Same ${[...new Set(shared.map((i) => IDENTIFIER_LABEL[i.kind]))].join(", ")} as the official site: ${shared.map((i) => i.value).join(", ")}`,
        "Either the brand runs this site too, or the site was copied from the official HTML including its tracking codes. Only the brand can tell which: ask before acting.",
        [...shared.map((i) => i.source), official.domain],
        { values: shared.map((i) => i.value), domains: [official.domain] },
      );

    // 4. Cookie/analytics configuration that names the official domain.
    const cookieOfficial = own("cookie_domain").filter((i) => isWithinDomains(i.value, officialDomains));
    if (cookieOfficial.length)
      add(
        "cookie_domain_official",
        "medium",
        `Cookie/analytics settings name the official domain (${cookieOfficial.map((i) => i.value).join(", ")})`,
        "A site only sets cookies for its own domain; a setting for the brand's domain was most likely copied from the official site.",
        cookieOfficial.map((i) => i.source),
        { values: cookieOfficial.map((i) => i.value) },
      );

    // 5. Legal pages copied from the official site.
    let best: { sim: number; mine: LegalPage; theirs: LegalPage } | undefined;
    for (const mine of facts.legalPages)
      for (const theirs of of.legalPages) {
        const sim = sketchSimilarity(mine.sketch, theirs.sketch);
        if (!best || sim > best.sim) best = { sim, mine, theirs };
      }
    if (best && best.sim >= 0.35) {
      const template = /\/policies\//.test(best.mine.url) && /\/policies\//.test(best.theirs.url);
      const strength: EvidenceStrength = best.sim >= 0.6 && !template ? "strong" : "medium";
      add(
        "copied_legal_text",
        strength,
        `${LEGAL_LABEL[best.mine.type]} is about ${pct(best.sim)} identical to the brand's ${LEGAL_LABEL[best.theirs.type]}`,
        `Resellers write their own legal pages; a copy of the brand's text (names and domains swapped) suggests a site that imitates the brand.${template ? " Both are Shopify's generated policy pages, which many unrelated shops share: weak on its own." : ""} The brand may license its texts: confirm.`,
        [best.mine.url, best.theirs.url],
        { domains: [official.domain] },
      );
    }
  }

  // 6. Legal/contact text names the official domain (e.g. the brand's mail address) on another site.
  const namesOfficial = facts.mentionedDomains.filter((d) => isWithinDomains(d, officialDomains));
  if (namesOfficial.length)
    add(
      "names_official_domain",
      "medium",
      `Legal/contact pages on ${domain} name the official domain ${namesOfficial.join(", ")}`,
      "A legal page that names the brand's own domain or mail address on another site was often copied from the brand. A reseller may refer to the brand for warranty: read the sentence.",
      facts.legalPages.filter((p) => !p.error).map((p) => p.url),
      { values: namesOfficial },
    );

  // 7. Legal text names other shops: a template copied from (or shared with) that site.
  const others = facts.mentionedDomains.filter((d) => !isWithinDomains(d, [...officialDomains, ...ctx.brand.authorizedDomains]));
  const suspects = others.filter((d) => ctx.suspectDomains.has(d));
  if (others.length)
    add(
      "names_other_site",
      suspects.length ? "medium" : "weak",
      `Legal/contact pages name other sites: ${others.slice(0, 5).join(", ")}${suspects.length ? ` (also suspects in this scan: ${suspects.join(", ")})` : ""}`,
      "Copied legal pages often still name the site they were copied from, which points to the same operator or kit. Other names can be suppliers, payment or delivery partners.",
      facts.legalPages.filter((p) => !p.error).map((p) => p.url),
      { values: others.slice(0, 5), domains: suspects },
    );

  // 8. Shared identifiers with other suspicious sites (this scan or other brands): a possible network.
  const relevant = ctx.matches.filter((m) => m.registrableDomain !== domain && !isWithinDomains(m.registrableDomain, [...officialDomains, ...ctx.brand.authorizedDomains]) && m.role === "suspect");
  const popularity = new Map<string, Set<string>>();
  for (const m of [...ctx.matches]) {
    const k = `${m.kind}|${m.value}`;
    const s = popularity.get(k) ?? new Set<string>();
    s.add(m.registrableDomain);
    popularity.set(k, s);
  }
  const byDomain = new Map<string, IdentifierMatch[]>();
  for (const m of relevant) {
    if (!SPECIFIC_KINDS.has(m.kind) || (popularity.get(`${m.kind}|${m.value}`)?.size ?? 0) > MAX_SHARED_DOMAINS) continue;
    byDomain.set(m.registrableDomain, [...(byDomain.get(m.registrableDomain) ?? []), m]);
  }
  for (const [other, list] of byDomain) {
    const legal = list.filter((m) => m.kind === "legal_text");
    const rest = list.filter((m) => m.kind !== "legal_text");
    const kinds = new Set(rest.map((m) => m.kind));
    if (legal.length >= MIN_LEGAL_KEYS) kinds.add("legal_text");
    if (!kinds.size) continue;
    const brands = [...new Set(list.map((m) => m.brandName).filter(Boolean))];
    const values = [...new Set(rest.map((m) => `${IDENTIFIER_LABEL[m.kind]} ${m.value}`)), ...(kinds.has("legal_text") ? ["same legal text"] : [])];
    add(
      "shared_identifiers",
      kinds.size >= 2 ? "strong" : "medium",
      `Shares ${values.join(", ")} with ${other}${brands.length ? ` (found for brand ${brands.join(", ")})` : ""}`,
      "One analytics, pixel, consent or shop account (or one legal text) on several sites usually means one operator or one copied kit. Agencies and theme sellers can reuse ids too: look at the other site before linking them.",
      [...list.map((m) => m.sourceUrl).filter((u): u is string => Boolean(u)), ...facts.identifiers.filter((i) => list.some((m) => m.kind === i.kind && m.value === i.value)).map((i) => i.source)],
      { values: [...new Set(list.map((m) => m.value))].slice(0, 8), domains: [other] },
    );
  }

  // 9. One TLS certificate for this and other (non-platform) domains.
  const sans = own("cert_san").map((i) => i.value).filter((d) => !isWithinDomains(d, officialDomains));
  if (sans.length && facts.cert)
    add(
      "shared_certificate",
      sans.some((d) => ctx.suspectDomains.has(d)) ? "medium" : "weak",
      `The TLS certificate also covers ${sans.slice(0, 5).join(", ")}`,
      "A certificate for a handful of names is usually requested by one owner for their own sites. Hosting companies sometimes bundle customers; check the other names.",
      [`tls:${domain}`],
      { values: sans.slice(0, 5), domains: sans.slice(0, 5) },
    );

  // 10. Contradictions in what the site says about itself.
  const presentsLocal = /^(nl|fr-be|nl-be)/i.test(ctx.lang ?? "") || /\.(nl|be)$/.test(domain);
  const far = facts.countries.filter((c) => ["CN", "HK", "SG", "TR"].includes(c));
  if (presentsLocal && far.length)
    add(
      "address_contradiction",
      "medium",
      `Presents itself as a Dutch/Belgian shop, but its address or phone details point to ${far.join(", ")}`,
      "Dropshipping and fake shops often show a local face with a return address or phone number abroad. Legitimate shops can ship from abroad too: check the returns terms.",
      facts.legalPages.filter((p) => !p.error).map((p) => p.url),
      { values: far },
    );
  if (facts.kvk.length >= 2)
    add(
      "conflicting_registration",
      "weak",
      `Pages state ${facts.kvk.length} different KvK numbers (${facts.kvk.join(", ")})`,
      "One shop normally has one registration; several numbers suggest copied pages. Check each in the KvK register.",
      facts.legalPages.filter((p) => !p.error).map((p) => p.url),
      { values: facts.kvk },
    );
  const readable = facts.legalPages.filter((p) => !p.error && p.words > 30);
  if (ctx.isShop && !readable.length && !facts.kvk.length && !facts.vat.length && !facts.entities.length)
    add(
      "missing_identity",
      "weak",
      "No company name, KvK/VAT number or readable legal pages found",
      "EU webshops must say who they are. Missing details are common on fake shops, but also on small or unfinished sites, or when our scanner could not read the pages.",
      [domain],
    );
  const platform = own("platform").find((i) => CROSS_BORDER_PLATFORMS.includes(i.value));
  if (platform)
    add(
      "cross_border_platform",
      "weak",
      `Built on ${platform.value}, a shop builder mostly used for cross-border dropshipping`,
      "A legitimate platform, but rarely used by EU brands' resellers. Context only.",
      [platform.source],
      { values: [platform.value] },
    );
  return ev;
}

/** Identifier values of several sites, indexed for matching within one scan. */
export function scanMatches(sites: { domain: string; role: "suspect" | "official"; ids: SiteIdentifier[] }[]): IdentifierMatch[] {
  return sites.flatMap((s) => s.ids.filter((i) => SPECIFIC_KINDS.has(i.kind)).map((i) => ({ kind: i.kind, value: i.value, registrableDomain: s.domain, role: s.role, sourceUrl: i.source })));
}
