/**
 * Website availability of findings: is the suspect website still there, and what does it show now?
 *
 * Availability is kept apart from the fraud assessment, the evidence and the human review: it lives in its own
 * columns (findings.site_status / site_checked_at / site_check) and never changes facts, assessment, review status,
 * evidence or cases. An offline website is NOT a takedown result: removal of a case still needs
 * recipient_confirmed or independently_verified (see caseFlow.ts).
 *
 * Rules (deterministic, free: DNS over HTTPS + safeFetch, no JavaScript, no paid providers):
 * - HTTP 401/403/406/429 and bot checks are "blocked", never "offline".
 * - Temporary failures (timeouts, refused/reset connections, 5xx, DNS lookup errors) are retried within a check.
 *   If they persist, the previous status is kept and the check is marked unverified. Only when the next check, at
 *   least an hour later, fails the same way does the status become "offline".
 * - "Offline" right away only when DNS itself says the name does not exist or has no address (asked twice).
 * - HTTP 200 alone is not a live webshop: the page must show shop markers (cart, checkout, prices) to count as one;
 *   an (almost) empty page is "unknown".
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { Budget } from "../discovery/budget";
import { inspectHtml } from "../discovery/inspect";
import { isPublicIp, mapLimit, sleep } from "../discovery/net";
import { isWithinDomains, registrableDomain } from "../discovery/normalize";
import { fetchErrorReason, type SafeFetchResult, safeFetch, UnsafeUrlError } from "../discovery/safeFetch";
import { MARKETPLACE_DOMAINS, SOCIAL_DOMAINS } from "../discovery/score";
import { isDelegated, resolve } from "../discovery/sources/dns";
import type { BrandProfile } from "../discovery/types";
import type { Database, Json } from "../lib/database.types";
import { platformOf } from "../lib/threats";
import { brandProfile } from "./mapping";
import { inactiveForReport, SITE_STATUS_LABEL, SITE_STATUSES, type SiteCheck, type SiteStatus, siteCheckOf, unverified } from "./siteStatus";

type Db = SupabaseClient<Database>;

export { inactiveForReport, SITE_STATUS_LABEL, SITE_STATUSES, type SiteStatus, unverified };

export const RECHECK_HOURS = 24;
/** A failure only becomes "offline" when it is seen again in a check at least this long after the first one. */
export const CONFIRM_OFFLINE_AFTER_MS = 60 * 60_000;
const ATTEMPTS = 3;
const RETRY_DELAYS_MS = [1500, 4000];
const MIN_TEXT = 60;

/** One observation of the site (raw facts of a single attempt, before classification). */
export interface SiteObservation {
  /** DNS: addresses found; [] = the name has no address; undefined = the lookup itself failed. */
  addresses?: string[];
  /** false = NXDOMAIN (not registered / deleted); true = delegated; undefined = unknown. */
  delegated?: boolean;
  error?: string;
  status?: number;
  finalUrl?: string;
  chain?: string[];
  title?: string;
  textLength?: number;
  brandMentions?: number;
  shopSignals?: string[];
  prices?: number;
  parkedSignals?: string[];
  inactiveSignals?: string[];
  challengeSignals?: string[];
  /** The finding's own page was gone (404/410) and the site's homepage was checked instead. */
  pageGone?: number;
}

export type { SiteCheck };

export interface Classified {
  status: SiteStatus;
  reasons: string[];
  /** A temporary failure: retry, and do not change a known status because of it. */
  transient?: boolean;
  /** Looks gone (connection failures, 404 on page and homepage): offline only once seen again later. */
  offlineCandidate?: boolean;
  redirect?: SiteCheck["redirect"];
}

const TRANSIENT_ERR = /timeout|connection refused|reset|socket|other side closed|ECONN|EPIPE|EHOSTUNREACH|ENETUNREACH|fetch failed|dns lookup failed|terminated/i;
const SUSPENDED_URL = /\/cgi-sys\/suspendedpage\.cgi|\/suspended(page)?(\.html?)?$|account-?suspended/i;
const SUSPENDED_TEXT = [/this account has been suspended/i, /website (is )?(temporarily )?(suspended|disabled|deactivated)/i, /domain (has been )?suspended/i, /site (has been )?(suspended|deactivated)/i, /deze website is (tijdelijk )?(opgeschort|gedeactiveerd|offline gehaald)/i];

/** Deterministic classification of one attempt. Pure. */
export function classifyObservation(o: SiteObservation, original: string, brand: Pick<BrandProfile, "officialDomains">): Classified {
  if (o.addresses === undefined && !o.error && o.status === undefined) return { status: "unknown", reasons: ["DNS lookup failed (resolver error)"], transient: true };
  if (o.addresses && o.addresses.length === 0) {
    return { status: "offline", reasons: [o.delegated === false ? "the domain does not exist in DNS (NXDOMAIN)" : "the domain has no address in DNS (does not resolve)"] };
  }
  if (o.addresses?.length && o.addresses.every((a) => !isPublicIp(a)))
    return { status: "unknown", reasons: [`the domain points to a private or reserved address (${o.addresses[0]}); often a hold or sinkhole, not proof of anything`] };
  if (o.error) {
    if (/unsafe: (non-public|host resolves to non-public)/i.test(o.error)) return { status: "unknown", reasons: [o.error] };
    if (/too many redirects/i.test(o.error)) return { status: "unknown", reasons: ["redirect loop (too many redirects)"] };
    if (/^tls|handshake|alert_|tlsv1|ssl/i.test(o.error)) return { status: "unknown", reasons: [`no working website for this name (${o.error})`], offlineCandidate: true };
    // Timeouts and refused/reset connections: retried, and only "offline" when a later check fails too.
    if (TRANSIENT_ERR.test(o.error)) return { status: "unknown", reasons: [`unreachable: ${o.error}`], transient: true, offlineCandidate: true };
    return { status: "unknown", reasons: [`could not read the site: ${o.error}`], transient: true };
  }
  const s = o.status ?? 0;
  const hostOf = (u: string | undefined) => {
    try {
      return u ? new URL(u).hostname : "";
    } catch {
      return "";
    }
  };
  if (o.challengeSignals?.length) return { status: "blocked", reasons: [`bot check shown instead of the site (${o.challengeSignals.slice(0, 2).join(", ")})`] };
  if ([401, 403, 406, 429].includes(s)) return { status: "blocked", reasons: [`HTTP ${s}: the site refuses automated access (not proof that it is offline)`] };
  if (s === 451) return { status: "suspended", reasons: ["HTTP 451: unavailable for legal reasons"] };
  if (s >= 500) return { status: "unknown", reasons: [`HTTP ${s} (server error)`], transient: true };
  if (s === 404 || s === 410) return { status: "unknown", reasons: [`HTTP ${s} on the page and the homepage`], offlineCandidate: true };
  if (s < 200 || s >= 400) return { status: "unknown", reasons: [`HTTP ${s}`] };
  const pageGone = o.pageGone ? [`the reported page itself is gone (HTTP ${o.pageGone}); the homepage was checked`] : [];
  if (SUSPENDED_URL.test(o.finalUrl ?? "") || o.inactiveSignals?.length) {
    return { status: "suspended", reasons: [...pageGone, `page shows: ${o.inactiveSignals?.length ? o.inactiveSignals.slice(0, 2).join(", ") : "a hosting suspension page"}`] };
  }
  const shop = o.shopSignals ?? [];
  if (o.parkedSignals?.length && !shop.length) return { status: "parked", reasons: [...pageGone, `parking or for-sale page (${o.parkedSignals.slice(0, 2).join(", ")})`] };
  const fromDomain = registrableDomain(hostOf(original) || original);
  const toHost = hostOf(o.finalUrl);
  const toDomain = registrableDomain(toHost);
  if (fromDomain && toDomain && fromDomain !== toDomain) {
    const official = isWithinDomains(toHost, brand.officialDomains);
    // Related: the destination still offers the brand in a shop (the threat moved). Official or anything else: unrelated.
    const related = !official && (o.brandMentions ?? 0) > 0 && shop.length > 0;
    return {
      status: "redirected",
      reasons: [...pageGone, official ? `redirects to the brand's official site ${toDomain}` : related ? `redirects to ${toDomain}, which still offers the brand in a shop` : `redirects to ${toDomain} (no shop offering the brand there)`],
      redirect: { to: o.finalUrl as string, related, official },
    };
  }
  if (/\/password\/?$/.test(new URL(o.finalUrl ?? original, original).pathname)) {
    return { status: "live_website", reasons: [...pageGone, "the shop is closed behind a password page (not selling now)"] };
  }
  if ((o.textLength ?? 0) < MIN_TEXT && !shop.length) return { status: "unknown", reasons: [...pageGone, `HTTP ${s} but the page is (almost) empty: content may need JavaScript, so it could not be judged`] };
  // A webshop needs shop markers backed by more than one marker or visible prices: HTTP 200 alone is not enough.
  if (shop.length >= 2 || (shop.length >= 1 && (o.prices ?? 0) > 0)) {
    return { status: "live_webshop", reasons: [...pageGone, `shop markers: ${shop.slice(0, 3).join(", ")}${o.prices ? `; ${o.prices} price(s) shown` : ""}${o.brandMentions ? `; brand mentioned ${o.brandMentions}x` : ""}`] };
  }
  return { status: "live_website", reasons: [...pageGone, `HTTP ${s}, readable page without shop markers${o.brandMentions ? `; brand mentioned ${o.brandMentions}x` : ""}`] };
}

export interface ObserveDeps {
  resolveHost?: (host: string, budget: Budget) => Promise<{ addresses?: string[]; delegated?: boolean }>;
  fetchPage?: (url: string, budget: Budget) => Promise<SafeFetchResult>;
  wait?: (ms: number) => Promise<void>;
}

async function defaultResolve(host: string, budget: Budget): Promise<{ addresses?: string[]; delegated?: boolean }> {
  const [a, aaaa] = await Promise.all([resolve(host, "A", budget), resolve(host, "AAAA", budget)]);
  if (a === null && aaaa === null) return {};
  const addresses = [...(a ?? []), ...(aaaa ?? [])].filter((x) => /^[\d.]+$|:/.test(x));
  if (addresses.length) return { addresses };
  // One of the lookups failed: not enough to say the name has no address.
  if (a === null || aaaa === null) return {};
  const delegated = await isDelegated(registrableDomain(host) ?? host, budget);
  return { addresses: [], delegated: delegated ?? undefined };
}

/** https first (lenient TLS on a certificate error, like the scan does), then http. */
async function defaultFetch(url: string, budget: Budget): Promise<SafeFetchResult> {
  const opts = { timeoutMs: 12_000, maxBytes: 800_000 };
  const https = url.replace(/^http:/, "https:");
  try {
    return await safeFetch(https, budget, opts);
  } catch (e) {
    if (e instanceof UnsafeUrlError) throw e;
    const why = fetchErrorReason(e);
    if (why.startsWith("tls")) {
      try {
        return await safeFetch(https, budget, { ...opts, allowInvalidTls: true });
      } catch {}
    }
    try {
      return await safeFetch(https.replace(/^https:/, "http:"), budget, opts);
    } catch (e2) {
      if (e2 instanceof UnsafeUrlError) throw e2;
      throw new Error(why.startsWith("tls") ? why : fetchErrorReason(e2));
    }
  }
}

function inspect(res: SafeFetchResult, brand: BrandProfile): SiteObservation {
  const p = inspectHtml(res.body, { finalUrl: res.finalUrl, status: res.status, chain: res.chain, bytes: res.bytes }, brand);
  const text = res.body.replace(/<(script|style|noscript)[^>]*>[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const extraSuspended = text.length < 4000 ? SUSPENDED_TEXT.map((re) => re.exec(text)?.[0]).filter((x): x is string => Boolean(x)) : [];
  return {
    status: res.status,
    finalUrl: res.finalUrl,
    chain: res.chain,
    title: p.title,
    textLength: text.length,
    brandMentions: p.brandMentions,
    shopSignals: p.shopSignals,
    prices: p.prices.length,
    parkedSignals: p.parkedSignals,
    inactiveSignals: [...new Set([...(p.inactiveSignals ?? []), ...extraSuspended.map((x) => x.toLowerCase())])],
    challengeSignals: p.challengeSignals ?? [],
  };
}

/** One attempt: DNS, then the page (and the homepage when the page itself is 404/410). */
export async function observeSite(url: string, brand: BrandProfile, budget: Budget, deps: ObserveDeps = {}): Promise<SiteObservation> {
  let host: string;
  try {
    host = new URL(url).hostname;
  } catch {
    return { error: "unparsable URL" };
  }
  const dns = await (deps.resolveHost ?? defaultResolve)(host, budget);
  if (dns.addresses === undefined) return {};
  if (dns.addresses.length === 0) return { addresses: [], delegated: dns.delegated };
  const fetchPage = deps.fetchPage ?? defaultFetch;
  const get = async (u: string): Promise<SiteObservation> => {
    try {
      return { addresses: dns.addresses, ...inspect(await fetchPage(u, budget), brand) };
    } catch (e) {
      return { addresses: dns.addresses, error: e instanceof UnsafeUrlError ? `unsafe: ${e.message}` : e instanceof Error && !("cause" in e && e.cause) ? e.message : fetchErrorReason(e) };
    }
  };
  const first = await get(url);
  if (first.status === 404 || first.status === 410) {
    const home = new URL("/", url).toString();
    if (home !== url) {
      const h = await get(home);
      if (!h.error) return { ...h, pageGone: first.status };
    }
  }
  return first;
}

/** Retries temporary failures within one check. Returns the last attempt's classification and observation. */
export async function checkSiteOnce(url: string, brand: BrandProfile, deps: ObserveDeps = {}): Promise<{ obs: SiteObservation; cls: Classified; attempts: number }> {
  const wait = deps.wait ?? sleep;
  let obs: SiteObservation = {};
  let cls: Classified = { status: "unknown", reasons: [] };
  let attempts = 0;
  for (let i = 0; i < ATTEMPTS; i++) {
    attempts++;
    const budget = new Budget({ maxPaidRequests: 0, maxAiCalls: 0, maxEstimatedUsd: 0, maxFreeRequests: 40 });
    obs = await observeSite(url, brand, budget, deps).catch((e) => ({ error: (e as Error).message }) as SiteObservation);
    cls = classifyObservation(obs, url, brand);
    // DNS "no address" is asked once more before it counts.
    const recheckDns = cls.status === "offline" && i === 0;
    if (!cls.transient && !recheckDns) break;
    if (i < ATTEMPTS - 1) await wait(RETRY_DELAYS_MS[i] ?? 4000);
  }
  return { obs, cls, attempts };
}

/** Combines this check with the previous one into the stored record. Pure. */
export function nextCheck(prev: SiteCheck | null | undefined, url: string, r: { obs: SiteObservation; cls: Classified; attempts: number }, now: Date, automatic = false): SiteCheck {
  const at = now.toISOString();
  const history = [...(prev ? [{ at: prev.checkedAt, status: prev.status, httpStatus: prev.httpStatus }] : []), ...(prev?.history ?? [])].slice(0, 10);
  const base = { checkedAt: at, checkedUrl: url, attempts: r.attempts, automatic, history, httpStatus: r.obs.status, finalUrl: r.obs.finalUrl, title: r.obs.title };
  const { cls } = r;
  if (cls.offlineCandidate) {
    const since = prev?.unreachableSince ?? at;
    if (now.getTime() - Date.parse(since) >= CONFIRM_OFFLINE_AFTER_MS) {
      return { ...base, status: "offline", verifiedAt: at, reasons: [...cls.reasons, `also failed at ${since.slice(0, 16).replace("T", " ")} UTC: confirmed after ${r.attempts} attempts in two checks`], unreachableSince: since };
    }
    return {
      ...base,
      status: prev?.status && prev.status !== "unknown" ? prev.status : "unknown",
      verifiedAt: prev?.verifiedAt,
      reasons: cls.reasons,
      unreachableSince: since,
      warning: `Could not verify: ${cls.reasons[0]} after ${r.attempts} attempts. Not counted as offline until a later check (from one hour on) fails too.${prev?.status && prev.status !== "unknown" ? ` Status kept from ${prev.verifiedAt?.slice(0, 10) ?? "the previous check"}.` : ""}`,
    };
  }
  if (cls.transient) {
    return {
      ...base,
      status: prev?.status ?? "unknown",
      verifiedAt: prev?.verifiedAt,
      reasons: cls.reasons,
      unreachableSince: prev?.unreachableSince,
      warning: `Could not verify: ${cls.reasons[0]} after ${r.attempts} attempts.${prev?.status && prev.status !== "unknown" ? ` Status kept from ${prev.verifiedAt?.slice(0, 10) ?? "the previous check"}.` : ""}`,
    };
  }
  const warning =
    cls.status === "blocked"
      ? "The site blocks automated checks: availability could not be verified. Open it in a normal browser before using it in a report."
      : cls.status === "unknown"
        ? `Could not verify: ${cls.reasons[0]}.`
        : undefined;
  return { ...base, status: cls.status, verifiedAt: at, reasons: cls.reasons, redirect: cls.redirect, warning };
}

/** Is this finding a website we can check (not a marketplace listing, social post or ad)? */
export function isWebsiteFinding(url: string): boolean {
  return platformOf(url).kind === "website";
}


export interface CheckFindingsResult {
  checked: number;
  skipped: number;
  changed: { id: string; from?: SiteStatus; to: SiteStatus }[];
  failed: string[];
  missingColumns?: boolean;
}

/**
 * Checks findings' websites and stores the result in the site_* columns only. Marketplace/social findings are skipped.
 * Stops starting new checks after `deadlineMs`.
 */
export async function checkFindings(
  db: Db,
  ids: string[],
  opts: { now?: () => Date; automatic?: boolean; concurrency?: number; deadlineMs?: number; deps?: ObserveDeps; log?: (m: string) => void } = {},
): Promise<CheckFindingsResult> {
  const out: CheckFindingsResult = { checked: 0, skipped: 0, changed: [], failed: [] };
  if (!ids.length) return out;
  const { data: rows, error } = await db.from("findings").select("id, url, site_check, brands(*)").in("id", ids.slice(0, 200));
  if (error) {
    out.missingColumns = /site_check/.test(error.message);
    opts.log?.(`availability: ${error.message}`);
    out.failed = ids;
    return out;
  }
  const started = Date.now();
  const now = opts.now ?? (() => new Date());
  await mapLimit(rows ?? [], opts.concurrency ?? 4, async (f) => {
    if (!f.brands || !isWebsiteFinding(f.url)) {
      out.skipped++;
      return;
    }
    if (opts.deadlineMs !== undefined && Date.now() - started > opts.deadlineMs) {
      out.failed.push(f.id);
      return;
    }
    try {
      const brand = availabilityBrand(f.brands);
      const prev = siteCheckOf(f.site_check);
      const r = await checkSiteOnce(f.url, brand, opts.deps);
      const next = nextCheck(prev, f.url, r, now(), opts.automatic);
      const { error: e } = await db.from("findings").update({ site_status: next.status, site_checked_at: next.checkedAt, site_check: next as unknown as Json }).eq("id", f.id);
      if (e) throw new Error(e.message);
      out.checked++;
      if (prev?.status !== next.status) out.changed.push({ id: f.id, from: prev?.status, to: next.status });
    } catch (e) {
      opts.log?.(`availability ${f.id}: ${(e as Error).message}`);
      out.failed.push(f.id);
    }
  });
  return out;
}

/**
 * The brand fields the check uses (name, aliases, official domains). Falls back to these alone when the full profile
 * does not validate (e.g. a prospect without official domains yet), so availability never depends on brand setup.
 */
function availabilityBrand(b: Parameters<typeof brandProfile>[0]): BrandProfile {
  try {
    return brandProfile(b);
  } catch {
    return { name: b.name, aliases: b.aliases ?? [], officialDomains: b.official_domains ?? [] } as unknown as BrandProfile;
  }
}

/** Review statuses whose websites are rechecked daily (open suspicious findings). Dismissed ones are left alone. */
export const OPEN_REVIEW_STATUSES = ["new", "watch", "confirmed_threat"] as const;

/**
 * Daily automatic recheck, a few per cron tick: open website findings at review priority (score >= minScore) or
 * reviewed as suspicious, never checked or checked more than RECHECK_HOURS ago. Oldest first.
 */
export async function recheckDueFindings(db: Db, opts: { limit?: number; minScore?: number; now?: Date; deadlineMs?: number; log?: (m: string) => void; deps?: ObserveDeps } = {}) {
  const now = opts.now ?? new Date();
  const cutoff = new Date(now.getTime() - RECHECK_HOURS * 3_600_000).toISOString();
  const platforms = [...new Set([...MARKETPLACE_DOMAINS, ...SOCIAL_DOMAINS, "facebook.com"])];
  const { data, error } = await db
    .from("findings")
    .select("id, url")
    .in("review_status", [...OPEN_REVIEW_STATUSES])
    .or(`review_status.neq.new,score.gte.${opts.minScore ?? 30}`)
    .not("registrable_domain", "in", `(${platforms.join(",")})`)
    .or(`site_checked_at.is.null,site_checked_at.lt.${cutoff}`)
    .order("site_checked_at", { ascending: true, nullsFirst: true })
    .limit((opts.limit ?? 6) * 3);
  if (error) {
    // Before migration 20261211160000_site_availability the columns do not exist: skip quietly.
    if (!/site_check/.test(error.message)) opts.log?.(`availability recheck: ${error.message}`);
    return { checked: 0, skipped: 0, changed: [], failed: [], missingColumns: /site_check/.test(error.message) } as CheckFindingsResult;
  }
  const ids = (data ?? []).filter((r) => isWebsiteFinding(r.url)).slice(0, opts.limit ?? 6).map((r) => r.id);
  return checkFindings(db, ids, { automatic: true, deadlineMs: opts.deadlineMs ?? 45_000, log: opts.log, deps: opts.deps, now: () => now });
}

export { siteCheckOf };
