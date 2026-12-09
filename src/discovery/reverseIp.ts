import { fetch } from "undici";
import type { Budget } from "./budget";
import { trustedDispatcher, UA } from "./net";
import { isWithinDomains, registrableDomain } from "./normalize";
import { rdapIp } from "./sources/rdap";
import type { BrandProfile, Candidate } from "./types";

/**
 * Bounded reverse IP discovery: other domains on the server of a site we already judged strongly suspicious. Fake-shop
 * networks often host dozens of country shops on one VPS (benchmark 2026-12-08: one lookup found 8 air up shops, 6 of
 * which no image search found). A shared IP never establishes common ownership or fraud: found domains enter as
 * ordinary candidates and are inspected and scored on their own page; the IP is context only.
 *
 * Seeds: candidates whose earlier assessment scored at least REVERSE_IP_MIN_SCORE and that were not themselves found by
 * reverse IP (depth 1, no recursion). Skipped: shared infrastructure (CDNs, shop platforms, large clouds, by RDAP
 * network name) and IPs with more than SHARED_HOST_DOMAINS domains (shared hosting). Each IP is looked up at most
 * once per REVERSE_IP_RECHECK_DAYS per brand. Provider: HackerTarget (free ~20 lookups/day; HACKERTARGET_API_KEY for
 * a membership quota).
 */
export const REVERSE_IP_MIN_SCORE = Number(process.env.REVERSE_IP_MIN_SCORE ?? 45);
export const REVERSE_IP_PER_SCAN = Number(process.env.REVERSE_IP_PER_SCAN ?? 3);
export const REVERSE_IP_RECHECK_DAYS = 14;
/** More domains than this on one IP: shared hosting, says nothing about a network. */
export const SHARED_HOST_DOMAINS = 60;
/** New candidates kept per IP. */
export const DOMAINS_PER_IP = 30;

const SHARED_NETWORK = /cloudflare|shopify|amazon|aws|google|microsoft|azure|akamai|fastly|vercel|netlify|wix|squarespace|automattic|wordpress|github|digitalocean-cdn|incapsula|imperva|sucuri|stackpath|bunny|cdn77|edgecast|limelight|godaddy|wpengine|kinsta/i;

export interface ReverseIpResult {
  seeds: number;
  lookedUp: string[];
  skipped: string[];
  added: number;
  errors: string[];
}

/** Domains HackerTarget lists for an IP; `note` carries a quota or error message instead. Throws when unreachable. */
export async function hackertargetReverseIp(ip: string, budget: Budget): Promise<{ domains: string[]; note?: string }> {
  budget.spend("hackertarget_reverse_ip", "paid", 0);
  const key = process.env.HACKERTARGET_API_KEY;
  // Plain-text API: one domain per line, or a message such as "API count exceeded".
  const res = await fetch(`https://api.hackertarget.com/reverseiplookup/?q=${encodeURIComponent(ip)}${key ? `&apikey=${encodeURIComponent(key)}` : ""}`, {
    headers: { "user-agent": UA },
    dispatcher: trustedDispatcher,
    signal: AbortSignal.timeout(20000),
  });
  const text = (await res.text()).slice(0, 200_000);
  if (/No DNS A records found/i.test(text)) return { domains: [] };
  const domains = text.split(/\r?\n/).map((l) => l.trim().toLowerCase()).filter((l) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(l));
  if (!domains.length || res.status !== 200) return { domains: [], note: `${res.status} ${text.slice(0, 120)}`.trim() };
  return { domains };
}

/**
 * Run bounded reverse IP from the store's suspicious candidates; new domains are passed to `add` (the pipeline upserts
 * them as domain candidates, inspected like any other). Never throws for provider failures (recorded in errors).
 */
export async function reverseIpStep(
  brand: BrandProfile,
  store: Map<string, Candidate>,
  budget: Budget,
  add: (domain: string, ip: string, seed: string) => boolean,
  opts: { lookup?: (ip: string, b: Budget) => Promise<{ domains: string[]; note?: string }>; networkOf?: (ip: string) => Promise<string | undefined>; now?: number } = {},
): Promise<ReverseIpResult> {
  const lookup = opts.lookup ?? hackertargetReverseIp;
  const networkOf = opts.networkOf ?? (async (ip: string) => (await rdapIp(ip, budget)).network);
  const now = opts.now ?? Date.now();
  const recent = new Set<string>();
  for (const c of store.values())
    for (const p of c.provenance) if (p.source === "reverse_ip" && now - Date.parse(p.at) < REVERSE_IP_RECHECK_DAYS * 86_400_000) recent.add(p.query);
  const seeds = [...store.values()]
    .filter((c) => (c.assessment?.score ?? 0) >= REVERSE_IP_MIN_SCORE && c.domain?.a?.length && !c.provenance.every((p) => p.source === "reverse_ip"))
    .filter((c) => !isWithinDomains(c.registrableDomain, [...brand.officialDomains, ...brand.authorizedDomains]))
    .sort((a, b) => (b.assessment?.score ?? 0) - (a.assessment?.score ?? 0));
  const out: ReverseIpResult = { seeds: seeds.length, lookedUp: [], skipped: [], added: 0, errors: [] };
  const done = new Set<string>();
  for (const seed of seeds) {
    if (out.lookedUp.length >= REVERSE_IP_PER_SCAN) break;
    for (const ip of seed.domain?.a ?? []) {
      if (out.lookedUp.length >= REVERSE_IP_PER_SCAN) break;
      if (done.has(ip) || recent.has(ip)) continue;
      done.add(ip);
      const network = await networkOf(ip).catch(() => undefined);
      if (network && SHARED_NETWORK.test(network)) {
        out.skipped.push(`${ip} (${network}: shared infrastructure)`);
        continue;
      }
      let res: { domains: string[]; note?: string };
      try {
        res = await lookup(ip, budget);
      } catch (e) {
        out.errors.push(`${ip}: ${(e as Error).message}`.slice(0, 160));
        if (/limit/i.test((e as Error).message)) return out;
        continue;
      }
      out.lookedUp.push(ip);
      if (res.note) {
        out.errors.push(`${ip}: ${res.note}`);
        if (/exceeded|quota/i.test(res.note)) return out;
        continue;
      }
      const domains = [...new Set(res.domains.map((d) => registrableDomain(d)).filter((d): d is string => Boolean(d)))];
      if (domains.length > SHARED_HOST_DOMAINS) {
        out.skipped.push(`${ip} (${domains.length} domains: shared hosting)`);
        continue;
      }
      for (const d of domains.filter((d) => d !== seed.registrableDomain).slice(0, DOMAINS_PER_IP)) if (add(d, ip, seed.registrableDomain)) out.added++;
    }
  }
  return out;
}
