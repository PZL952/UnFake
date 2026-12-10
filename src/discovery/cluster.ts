import type { Candidate } from "./types";

const net24 = (ip: string) => ip.split(".").slice(0, 3).join(".");

/** Shared platforms (Shopify, Cloudflare): co-hosting there says nothing about ownership. */
function isSharedPlatform(ip: string): boolean {
  const [a, b, c] = ip.split(".").map(Number) as [number, number, number];
  if (a === 23 && b === 227 && c === 38) return true; // Shopify
  if (a === 104 && b >= 16 && b <= 31) return true; // Cloudflare 104.16.0.0/12
  if (a === 172 && b >= 64 && b <= 71) return true; // Cloudflare 172.64.0.0/13
  return false;
}

/**
 * Relationship hints between domain candidates (deterministic):
 *  - shares registrar AND /24 network with domains already known to be official/brand-owned
 *    -> probably part of the brand's own defensive portfolio (confirm with brand; never auto-dismiss)
 *  - >= 3 non-brand lookalikes registered via the same registrar within 12 months -> possible campaign
 *  - same unusual asset directory (page.assetFingerprints) as other sites -> probably one shop kit / operator
 *  - same analytics/pixel id, Shopify store or JSON-LD parent site (page.siteIds) as other sites -> probably one operator
 * Shop kits and shared ids are relationships, not fraud evidence: one retailer's country sites share a pixel too.
 * They become "related_suspect" (scored) only when a related site has fraud evidence of its own (its first-pass
 * assessment.dimensions); related sites with the same name on other TLDs are "sister_sites" (one company abroad).
 */
export function clusterHints(cands: Candidate[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const owned = cands.filter((c) => c.assessment && ["official", "authorized_or_brand_owned"].includes(c.assessment.category));
  const ownedNets = new Set(owned.flatMap((c) => (c.domain?.a ?? []).filter((ip) => !isSharedPlatform(ip)).map(net24)));
  const ownedRegistrars = new Set(owned.map((c) => c.domain?.registrar?.toLowerCase()).filter(Boolean));
  const others = cands.filter((c) => !owned.includes(c));
  const kits = shopKitPeers(others);
  const operators = operatorPeers(others);
  for (const c of others) {
    const hints: string[] = [];
    const sameNet = (c.domain?.a ?? []).some((ip) => ownedNets.has(net24(ip)));
    const sameReg = c.domain?.registrar && ownedRegistrars.has(c.domain.registrar.toLowerCase());
    if (sameNet && sameReg) hints.push("brand_portfolio: same registrar and network as brand-owned domains");
    else if (sameNet) hints.push("brand_portfolio_weak: same network as brand-owned domains");
    const reg = c.domain?.registrar?.toLowerCase();
    const t = c.domain?.registeredAt ? Date.parse(c.domain.registeredAt) : NaN;
    // A wave of look-alike registrations is a campaign only while it is recent: brand-named domains registered at one
    // registrar 20 years ago are usually the brand's own defensive portfolio.
    if (reg && !sameReg && !Number.isNaN(t) && Date.now() - t < CAMPAIGN_WINDOW_MS) {
      const peers = others.filter((o) => {
        const ot = o.domain?.registeredAt ? Date.parse(o.domain.registeredAt) : NaN;
        return o.domain?.registrar?.toLowerCase() === reg && !Number.isNaN(ot) && Math.abs(ot - t) < 365 * 86_400_000;
      });
      if (peers.length >= 3) hints.push(`campaign: ${peers.length} lookalikes via ${c.domain?.registrar} within 12 months`);
    }
    const kit = kits.get(c.id);
    if (kit) hints.push(kit.hint);
    const op = operators.get(c.id);
    if (op) hints.push(op.hint);
    const peers = [...new Set([...(kit?.peers ?? []), ...(op?.peers ?? [])])];
    const byDomain = new Map(others.map((o) => [o.registrableDomain, o]));
    const suspects = peers.filter((p) => (byDomain.get(p)?.assessment?.dimensions?.fraudEvidence ?? 0) >= RELATED_FRAUD_MIN);
    if (suspects.length) hints.push(`related_suspect: tied by ${op ? "a shared tracking id" : "a shared shop kit"} to ${suspects.slice(0, 3).join(", ")}, which show fraud indicators of their own`);
    const label = (d: string) => d.split(".")[0] ?? d;
    const sisters = peers.filter((p) => label(p) === label(c.registrableDomain));
    if (sisters.length) hints.push(`sister_sites: the same name on ${sisters.slice(0, 4).join(", ")} with shared site code (one company's sites in several countries)`);
    if (hints.length) out.set(c.id, hints);
  }
  return out;
}

/** Fraud evidence (first pass) a related site needs before the relation counts as fraud evidence here. */
const RELATED_FRAUD_MIN = 25;
/** Registrations older than this are not a current look-alike campaign. */
const CAMPAIGN_WINDOW_MS = 2 * 365 * 86_400_000;

/** A directory shared by more sites than this is a platform convention, not one operator's kit. */
const MAX_KIT_SITES = 8;

/** Candidates whose pages share an unusual asset directory with pages on other registrable domains. */
function shopKitPeers(cands: Candidate[]): Map<string, { hint: string; peers: string[] }> {
  const domainsBySeg = new Map<string, Set<string>>();
  for (const c of cands)
    for (const seg of c.page?.assetFingerprints ?? []) {
      const set = domainsBySeg.get(seg) ?? new Set<string>();
      set.add(c.registrableDomain);
      domainsBySeg.set(seg, set);
    }
  const out = new Map<string, { hint: string; peers: string[] }>();
  for (const c of cands) {
    const segs = (c.page?.assetFingerprints ?? []).filter((seg) => {
      const n = domainsBySeg.get(seg)?.size ?? 0;
      return n >= 2 && n <= MAX_KIT_SITES;
    });
    if (!segs.length) continue;
    const peers = [...new Set(segs.flatMap((seg) => [...(domainsBySeg.get(seg) ?? [])]))].filter((d) => d !== c.registrableDomain).sort();
    out.set(c.id, { hint: `shop_kit: same unusual asset path (/${segs.slice(0, 3).join("/, /")}/) as ${peers.slice(0, 5).join(", ")}`, peers });
  }
  return out;
}

/** Candidates whose page code carries an operator id (analytics, pixel, Shopify store, JSON-LD parent) that pages on
 * other registrable domains carry too. Ids on more than MAX_KIT_SITES domains are a vendor's, not one operator's. */
function operatorPeers(cands: Candidate[]): Map<string, { hint: string; peers: string[] }> {
  const domainsById = new Map<string, Set<string>>();
  for (const c of cands)
    for (const id of c.page?.siteIds ?? []) {
      const set = domainsById.get(id) ?? new Set<string>();
      set.add(c.registrableDomain);
      domainsById.set(id, set);
    }
  const out = new Map<string, { hint: string; peers: string[] }>();
  for (const c of cands) {
    const ids = (c.page?.siteIds ?? []).filter((id) => {
      const n = domainsById.get(id)?.size ?? 0;
      return n >= 2 && n <= MAX_KIT_SITES;
    });
    if (!ids.length) continue;
    const peers = [...new Set(ids.flatMap((id) => [...(domainsById.get(id) ?? [])]))].filter((d) => d !== c.registrableDomain).sort();
    out.set(c.id, { hint: `same_operator: same ${ids.slice(0, 3).join(", ")} as ${peers.slice(0, 5).join(", ")}`, peers });
  }
  return out;
}
