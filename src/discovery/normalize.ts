import { createHash } from "node:crypto";
import { parse } from "tldts";

const TRACKING_PARAMS = /^(utm_|gclid$|fbclid$|msclkid$|mc_|ref$|_ga$|srsltid$)/i;

/** Canonical URL used for deduplication. Returns null for non-http(s) or unparsable input. */
export function normalizeUrl(input: string): string | null {
  let u: URL;
  try {
    u = new URL(input.trim().includes("://") ? input.trim() : `https://${input.trim()}`);
  } catch {
    return null;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  u.protocol = "https:";
  u.hash = "";
  u.username = "";
  u.password = "";
  u.hostname = u.hostname.toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
  if (u.port === "443" || u.port === "80") u.port = "";
  const params = [...u.searchParams.entries()]
    .filter(([k]) => !TRACKING_PARAMS.test(k))
    .sort(([a], [b]) => a.localeCompare(b));
  u.search = "";
  for (const [k, v] of params) u.searchParams.append(k, v);
  let path = u.pathname.replace(/\/{2,}/g, "/");
  if (path.length > 1) path = path.replace(/\/$/, "");
  u.pathname = path;
  return u.toString();
}

/**
 * Second-level names sold like a public suffix that the PSL lookup (ICANN section) does not treat as one, so it
 * returns the shared name for every shop under it. Measured: amazon.com.be became "com.be"; fake-shop networks use
 * the CentralNic-style names (brand.com.de, tedbaker.com.de, havaianas.com.de on one IP, 2026-12-07).
 */
const EXTRA_SUFFIXES = new Set(["com.be", "com.de", "de.com", "eu.com", "uk.com", "us.com", "co.com", "gb.net", "uk.net"]);

export function registrableDomain(hostOrUrl: string): string | null {
  const p = parse(hostOrUrl);
  if (!p.domain || p.isIp) return null;
  const domain = p.domain.toLowerCase();
  if (EXTRA_SUFFIXES.has(domain) && p.subdomain) return `${p.subdomain.toLowerCase().split(".").pop()}.${domain}`;
  return domain;
}

export function hostOf(url: string): string {
  return new URL(url).hostname.toLowerCase();
}

export function sha256(s: string | Buffer): string {
  return createHash("sha256").update(s).digest("hex");
}

export function candidateId(normalizedUrl: string): string {
  return sha256(normalizedUrl).slice(0, 32);
}

/** True when host equals or is a subdomain of one of the given registrable domains. */
export function isWithinDomains(host: string, domains: string[]): boolean {
  const h = host.toLowerCase().replace(/^www\./, "");
  return domains.some((d) => {
    const dd = d.toLowerCase().replace(/^www\./, "");
    return h === dd || h.endsWith(`.${dd}`);
  });
}
