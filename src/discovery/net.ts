import { lookup as dnsLookup } from "node:dns";
import { isIP } from "node:net";
import { Agent, type Dispatcher, EnvHttpProxyAgent, fetch } from "undici";

/** Reject loopback, private, link-local, CGNAT, multicast, reserved and mapped addresses. */
export function isPublicIp(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) {
    const p = ip.split(".").map(Number) as [number, number, number, number];
    const [a, b] = p;
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 100 && b >= 64 && b <= 127) return false; // CGNAT
    if (a === 192 && b === 0 && (p[2] === 0 || p[2] === 2)) return false;
    if (a === 198 && (b === 18 || b === 19)) return false;
    if (a === 198 && b === 51 && p[2] === 100) return false;
    if (a === 203 && b === 0 && p[2] === 113) return false;
    return true;
  }
  if (v === 6) {
    const s = ip.toLowerCase();
    if (s === "::" || s === "::1") return false;
    const mapped = s.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped?.[1]) return isPublicIp(mapped[1]);
    if (/^f[cd]/.test(s) || /^fe[89ab]/.test(s) || /^ff/.test(s)) return false;
    if (s.startsWith("2001:db8") || s.startsWith("64:ff9b") || s.startsWith("100:")) return false;
    return true;
  }
  return false;
}

export const proxied = Boolean(process.env.HTTPS_PROXY || process.env.https_proxy);

/**
 * Dispatcher for untrusted hosts. Direct mode: DNS is resolved at connect time and private targets
 * are refused (prevents DNS-rebinding SSRF). Behind an egress proxy (dev sandbox) the proxy
 * connects, so callers must also pre-check resolution via DoH (see safeFetch).
 */
type LookupCb = (err: Error | null, address: string | { address: string; family: number }[], family?: number) => void;

/** DNS lookup that refuses non-public addresses at connect time (prevents DNS-rebinding SSRF). */
export function guardedLookup(hostname: string, options: { all?: boolean }, cb: LookupCb) {
  dnsLookup(hostname, { all: true }, (err, addrs) => {
    if (err) return cb(err, "", 4);
    const list = addrs.filter((a) => isPublicIp(a.address));
    const first = list[0];
    if (!first) return cb(new Error(`refused non-public address for ${hostname}`), "", 4);
    if (options.all) return cb(null, list);
    cb(null, first.address, first.family);
  });
}

const guarded = (rejectUnauthorized: boolean): Dispatcher =>
  proxied
    ? new EnvHttpProxyAgent({ connect: { timeout: 8000 } })
    : new Agent({ connect: { timeout: 8000, rejectUnauthorized, lookup: guardedLookup as never } });

/**
 * Dispatcher for untrusted hosts. Direct mode: private targets are refused at connect time.
 * Behind an egress proxy (dev sandbox) the proxy connects, so safeFetch also pre-checks via DoH.
 */
export const untrustedDispatcher: Dispatcher = guarded(true);
/**
 * Same, but accepts invalid/expired TLS certificates. Used ONLY to read public pages of suspicious
 * sites whose certificate is broken (common for fake shops); we never send credentials or cookies.
 * The certificate failure itself is recorded as a signal. No effect behind the dev proxy.
 */
export const lenientTlsDispatcher: Dispatcher = guarded(false);

/** Dispatcher for trusted, fixed API hosts (DoH, RDAP, providers). */
export const trustedDispatcher: Dispatcher = proxied ? new EnvHttpProxyAgent() : new Agent();

export async function getJson<T = unknown>(
  url: string,
  init: { headers?: Record<string, string>; method?: string; body?: string; timeoutMs?: number } = {},
): Promise<{ status: number; json: T | null }> {
  const res = await fetch(url, {
    method: init.method ?? "GET",
    headers: { accept: "application/json", "user-agent": UA, ...init.headers },
    body: init.body,
    dispatcher: trustedDispatcher,
    signal: AbortSignal.timeout(init.timeoutMs ?? 20000),
  });
  const text = await res.text();
  let json: T | null = null;
  try {
    json = JSON.parse(text) as T;
  } catch {
    json = null;
  }
  return { status: res.status, json };
}

/** API calls identify honestly. */
export const UA = "UnfakeResearchBot/0.1 (brand-protection research)";
/**
 * Page inspection uses a mainstream browser UA by default because many suspicious shops serve
 * different content (or 403) to bot UAs. This is not used to defeat CAPTCHAs, logins or other access
 * controls: if a site blocks us we record "unavailable". Override with INSPECT_USER_AGENT.
 */
export const INSPECT_UA =
  process.env.INSPECT_USER_AGENT ??
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

export async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i] as T, i);
    }
  });
  await Promise.all(workers);
  return out;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
