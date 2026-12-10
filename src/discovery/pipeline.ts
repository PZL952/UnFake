/**
 * Discovery pipeline shared by the PoC CLI (file store) and the app job runner (database store).
 * Mutates and returns the candidate store; never submits anything anywhere.
 */
import { type Budget, BudgetExceeded, PILOT_DEFAULTS } from "./budget";
import { AiCallFailed, aiConfigured, classifyCandidate } from "./classify";
import { clusterHints } from "./cluster";
import { shareDomainFacts } from "./evidence";
import { inspectHtml } from "./inspect";
import { mapLimit } from "./net";
import { candidateId, isWithinDomains, normalizeUrl, registrableDomain } from "./normalize";
import { collectOfficialPhotos, officialProperties } from "./officialPhotos";
import { domainProductWords, generatePermutations, matchesBrandToken } from "./permutations";
import { checkPagePhoto, fetchPageImages, fingerprintUrl, type ImageFingerprint, type PhotoCheck, sscdUrl } from "./photoMatch";
import { comparePrices, type MarketOffer } from "./priceCheck";
import { brandNameTypo } from "./relevance";
import { KNOWN_RETAILERS } from "./retailers";
import { reverseIpStep } from "./reverseIp";
import { fetchErrorReason, safeFetch, UnsafeUrlError } from "./safeFetch";
import {
  advertiserNamesBrand,
  assessDomainCandidate,
  assessListing,
  deferredAssessment,
  foundByPhoto,
  laneOf,
  linkedDomains,
  listingFacts,
  markDuplicateListings,
  markDuplicateSocial,
  PLATFORM_DOMAINS,
  SOCIAL_DOMAINS,
} from "./score";
import { extractShopFacts, PAGE_EXTRACTOR, type ShopFacts, visibleText } from "./shopFacts";
import { isDelegated, resolve } from "./sources/dns";
import { metaAdsConfigured, searchMetaAds } from "./sources/metaAds";
import { fetchNrdDay } from "./sources/nrdFeed";
import { type IpInfo, rdapDomain, rdapIp, waybackLatest, waybackSnapshot } from "./sources/rdap";
import {
  adsTransparencyAdvertiserUrl,
  dataForSeoConfigured,
  type GoogleAdCreative,
  type GoogleAdvertiser,
  googleAds,
  googleAdvertisers,
  MAX_IMAGE_QUERIES,
  type PendingSearch,
  planQueries,
  runSearch,
  SearchDeferred,
  type SearchQuery,
} from "./sources/search";
import { urlscanDiscover } from "./sources/urlscanSearch";
import { lensConfigured, lensExactMatches, visionConfigured, visionWebDetection } from "./sources/visualSearch";
import { type BrandProfile, type Candidate, type GoogleAdsFacts, isPhotoSource, type PageFacts, type Provenance, type ThreatCategory, type UrlscanSighting } from "./types";
import { engineVersion } from "./version";

export interface DiscoveryOptions {
  typos: boolean;
  search?: boolean;
  /** Public urlscan.io search for brand-titled and brand-named hosts (free; on unless false). */
  urlscanSearch?: boolean;
  /** Google Ads Transparency checks (DataForSEO; on when search is on). */
  googleAds?: boolean;
  reinspect?: boolean;
  nrd?: { date: string; names: string[] }[];
  maxPaidRequests?: number;
  maxAiCalls?: number;
  /** Paid search tasks a previous scan posted but could not collect in time. */
  pendingSearch?: PendingSearch[];
  /** How long one search task may be polled before it is deferred to the next scan. Default 10 min. */
  searchWaitMs?: number;
  /** Cloud Vision / Google Lens photo search (on when their keys are set and search is on, unless false). */
  visualSearch?: boolean;
  /** Requests each visual provider already made this calendar month (all scans), for the monthly hard limit. */
  visualMonthUsed?: Record<string, number>;
  /** `${provider}|${image}` searched by a recent scan of this brand: not searched again (incremental scanning). */
  visualSearchedRecently?: string[];
  /** Time (epoch ms) by which the scan should be done (a cron function has 800 s). Optional steps that would run past
   * it are skipped and reported: photo search, and photo checks / SSCD near the end. */
  deadlineAt?: number;
  /** Reverse IP lookups from suspicious sites (on unless false; free provider, small daily quota). */
  reverseIp?: boolean;
  /** Lookalike-domain generation + DNS check (step 1; on unless false). Off in Certificate Transparency scans. */
  permutations?: boolean;
  /** Domains from the Certificate Transparency monitor (src/ops/ctWatch.ts), entered as domain candidates. */
  seedDomains?: { domain: string; query: string; detail: string; at: string }[];
  /** Inspect only these registrable domains this scan (a CT scan inspects its new domains, not the whole store). */
  inspectOnly?: string[];
  cacheDir: string;
  log?: (msg: string) => void;
}

export interface DiscoveryResult {
  metrics: Record<string, number | string>;
  candidates: Candidate[];
  reviewQueue: Candidate[];
  /** Search tasks still running at DataForSEO; pass them to the next scan as opts.pendingSearch. */
  pendingSearch: PendingSearch[];
}

/** Search-found web pages fetched per scan (bounded run time; free requests). */
const MAX_WEB_FETCHES = 60;
/** Candidates found by image search whose page images are fetched and compared with the official photo per scan. */
const MAX_PHOTO_CHECKS = 60;
/** Candidates whose provider image (Lens thumbnail, Vision match) is compared per scan: one small image each. */
const MAX_PROVIDER_IMAGE_CHECKS = Number(process.env.PROVIDER_IMAGE_CHECKS_PER_SCAN ?? 250);
/** SSCD second-stage checks per scan (~0.6 s CPU each): bounded so a scan stays within the cron run time. */
const MAX_SSCD_CHECKS = Number(process.env.SSCD_CHECKS_PER_SCAN ?? 60);
/** Distinctive official reference photos collected per brand for photo search (configurable). */
export const VISUAL_REFERENCE_MAX = Number(process.env.VISUAL_REFERENCE_MAX ?? 30);

/** Sources whose candidates are whole domains, inspected at their home page. */
const DOMAIN_SOURCES = new Set(["permutation_dns", "nrd_feed", "urlscan_search", "reverse_ip", "ct_log"]);

/** A page we actually read that shows the brand (worth keeping as evidence when a later fetch fails). */
export const isGoodPage = (p: PageFacts | undefined): p is PageFacts =>
  Boolean(p && !p.error && p.httpStatus > 0 && p.httpStatus < 400 && !p.challengeSignals?.length && !p.inactiveSignals?.length && p.brandMentions > 0);

/** Merge urlscan sightings, newest first, at most 3. */
export function mergeSightings(old: UrlscanSighting[] | undefined, add: UrlscanSighting[]): UrlscanSighting[] {
  const all = [...(old ?? []), ...add].filter((s, i, a) => a.findIndex((x) => x.resultUrl === s.resultUrl) === i);
  return all.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 3);
}

/** Deferred tasks older than this are dropped (DataForSEO keeps results for a limited time). */
const PENDING_SEARCH_MAX_AGE_MS = 3 * 86_400_000;

const now = () => new Date().toISOString();

export async function nrdDays(days: number, budget: Budget, cacheDir: string) {
  const out: { date: string; names: string[] }[] = [];
  for (let i = 1; i <= days; i++) {
    const date = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
    const names = await fetchNrdDay(date, cacheDir, budget).catch(() => null);
    if (names) out.push({ date, names });
  }
  return out;
}

export function upsert(store: Map<string, Candidate>, brandId: string, url: string, prov: Provenance, extra: Partial<Candidate> = {}) {
  const n = normalizeUrl(url);
  if (!n) return null;
  const host = new URL(n).hostname;
  const reg = registrableDomain(host);
  if (!reg) return null;
  const id = candidateId(n);
  const existing = store.get(id);
  if (existing) {
    existing.lastSeen = prov.at;
    if (!existing.provenance.some((p) => p.source === prov.source && p.query === prov.query)) existing.provenance.push(prov);
    return existing;
  }
  const c: Candidate = {
    id, brandId, url, normalizedUrl: n, host, registrableDomain: reg, firstSeen: prov.at, lastSeen: prov.at,
    provenance: [prov], retrieval: "discovered", ...extra,
  };
  store.set(id, c);
  return c;
}

export async function runDiscovery(brand: BrandProfile, store: Map<string, Candidate>, budget: Budget, opts: DiscoveryOptions): Promise<DiscoveryResult> {
  const t0 = Date.now();
  const timeLeft = () => (opts.deadlineAt ?? Number.POSITIVE_INFINITY) - Date.now();
  // Seconds per step, so a scan that nears the function's time limit shows where the time went.
  const steps: Record<string, number> = {};
  let lapAt = t0;
  const lap = (name: string) => {
    steps[name] = Math.round((Date.now() - lapAt) / 1000);
    lapAt = Date.now();
  };
  const nrd = opts.nrd ?? [];
  const limits = { maxPaidRequests: opts.maxPaidRequests ?? PILOT_DEFAULTS.maxPaidRequests, maxAiCalls: opts.maxAiCalls ?? PILOT_DEFAULTS.maxAiCalls };
  const metrics: Record<string, number | string> = { brand: brand.name, startedAt: now(), engineVersion: engineVersion() };

  // 0. The brand's own properties linked from its official site (or the site's latest archive capture when the live
  // site blocks us): its social accounts and brand-named domains it links to are not look-alikes. Free, <= 4 fetches.
  const own = await officialProperties(brand, budget).catch(() => ({ social: [], domains: [], markets: [], via: [] }));
  brand.officialSocial = [...new Set([...brand.officialSocial, ...own.social])];
  brand.officialLinked = [...new Set([...brand.officialLinked, ...own.domains])];
  brand.officialMarkets = [...new Set([...brand.officialMarkets, ...(own.markets ?? [])])];
  if (own.markets?.length) metrics.officialMarkets = own.markets.join(", ").slice(0, 300);
  if (own.social.length) metrics.officialSocialAccounts = own.social.join(", ").slice(0, 300);
  if (own.domains.length) metrics.officialLinkedDomains = own.domains.join(", ").slice(0, 300);
  if (own.via.length) metrics.officialLinksReadFrom = own.via.join(", ");

  lap("official");
  // 0b. Domains seen in Certificate Transparency logs (matched centrally by the CT monitor): domain candidates.
  for (const s of opts.seedDomains ?? []) {
    if (isWithinDomains(s.domain, [...brand.officialDomains, ...brand.authorizedDomains, ...PLATFORM_DOMAINS])) continue;
    upsert(store, brand.id, `https://${s.domain}/`, { source: "ct_log", query: s.query, at: s.at, detail: s.detail.slice(0, 300) });
  }
  if (opts.seedDomains?.length) metrics.ctDomains = opts.seedDomains.length;
  // 1. Lookalike domain generation -> registered? (NS delegation)
  const perms = opts.permutations === false ? [] : generatePermutations(brand.domainTokens, { typos: opts.typos, productWords: domainProductWords(brand.categoryTerms) });
  metrics.permutationsGenerated = perms.length;
  const registered: { domain: string; kind: string }[] = [];
  let dnsErrors = 0;
  await mapLimit(perms, 16, async (p) => {
    try {
      const r = await isDelegated(p.domain, budget);
      if (r === null) dnsErrors++;
      else if (r) registered.push(p);
    } catch (e) {
      if (e instanceof BudgetExceeded) throw e;
      dnsErrors++;
    }
  });
  metrics.permutationsRegistered = registered.length;
  metrics.dnsErrors = dnsErrors;
  for (const p of registered)
    upsert(store, brand.id, `https://${p.domain}/`, { source: "permutation_dns", query: p.domain, at: now(), detail: p.kind });

  lap("lookalikes");
  // 2. Shared newly-registered-domain feed
  let nrdMatches = 0;
  for (const day of nrd) {
    for (const name of day.names) {
      if (matchesBrandToken(name, brand.domainTokens)) {
        nrdMatches++;
        upsert(store, brand.id, `https://${name}/`, { source: "nrd_feed", query: `whoisds ${day.date}`, at: now() });
      }
    }
  }
  metrics.nrdDaysScanned = nrd.length;
  metrics.nrdNamesScanned = nrd.reduce((n, d) => n + d.names.length, 0);
  metrics.nrdMatches = nrdMatches;

  lap("nrd");
  // 2b. Public urlscan.io scans: hosts whose page title names the brand (also without the brand in the domain) or
  // whose name starts with a brand token, plus brand-relevant hosts on the same dedicated IP. Free, bounded.
  if (opts.urlscanSearch !== false) {
    try {
      const r = await urlscanDiscover(brand, budget, { skip: [...PLATFORM_DOMAINS, ...KNOWN_RETAILERS] });
      const hosts = new Set<string>();
      for (const h of r.hits) {
        const c = upsert(store, brand.id, `https://${h.host}/`, { source: "urlscan_search", query: h.query, at: now(), detail: h.why.slice(0, 300) });
        if (!c) continue;
        hosts.add(h.host);
        const { host: _h, query: _q, why: _w, ...seen } = h;
        c.urlscanSeen = mergeSightings(c.urlscanSeen, [seen]);
      }
      metrics.urlscanSearches = r.searches;
      metrics.urlscanHosts = hosts.size;
      if (r.errors.length) metrics.urlscanErrors = `${r.errors.length} failed; first: ${r.errors[0]}`;
    } catch (e) {
      if (e instanceof BudgetExceeded) throw e;
      metrics.urlscanErrors = (e as Error).message.slice(0, 300);
    }
  }

  // Google Ads Transparency checks (step 3c and 5) get their own paid tasks, reserved before search plans its queries.
  const googleAdsOn = opts.search !== false && dataForSeoConfigured() && opts.googleAds !== false;
  const reservedPaid = googleAdsOn ? GOOGLE_ADS_TASKS : 0;

  const typo = brandNameTypo(brand);
  if (typo) {
    metrics.brandNameWarning = `brand name "${brand.name}" differs from its own domain "${typo}" by one or two letters: probably a typo (searches use the name)`;
    opts.log?.(`warning: ${metrics.brandNameWarning}`);
  }

  // Fingerprints of official photos, fetched once per scan (free; used to pick distinct photos and to verify matches).
  const officialPrints = new Map<string, Promise<ImageFingerprint | undefined>>();
  const officialPrint = (u: string) => {
    let f = officialPrints.get(u);
    if (!f) {
      f = fingerprintUrl(u, budget, { windows: true });
      officialPrints.set(u, f);
    }
    return f;
  };
  let photoPlan = { entered: 0, site: 0 };

  // Reference photos for photo search, collected once per scan. Photos the operator entered on the brand page come
  // first (manual selection and approval); the rest are read from the official site only (never from other shops):
  // distinctive product photos, one per product first, then other angles; repeats and banners left out.
  const visualOn = opts.search !== false && opts.visualSearch !== false && (visionConfigured() || lensConfigured());
  const wantRefs = Math.max(dataForSeoConfigured() && opts.search !== false ? MAX_IMAGE_QUERIES : 0, visualOn ? VISUAL_REFERENCE_MAX : 0);
  const enteredPhotos = [...new Set(brand.products.map((p) => p.image).filter((u): u is string => Boolean(u)))];
  const site = wantRefs > enteredPhotos.length ? await collectOfficialPhotos(brand, budget, { max: wantRefs - enteredPhotos.length, fingerprint: officialPrint }).catch(() => undefined) : undefined;
  const sitePhotos = site?.photos ?? [];
  const references = [
    ...enteredPhotos.map((image) => ({ image, page: "", reason: "entered by an operator on the brand page" })),
    ...(site?.references ?? []),
  ].slice(0, Math.max(wantRefs, enteredPhotos.length));
  if (wantRefs) {
    metrics.officialPhotosRead = site
      ? `${sitePhotos.length} distinctive photos from ${site.productPages} product pages (${site.pagesFetched} pages fetched, ${site.dropped} repeats/banners left out)${site.reason ? `; ${site.reason}` : ""}`
      : enteredPhotos.length >= wantRefs
        ? "not needed (enough photos entered)"
        : "failed";
    // Every reference photo with its source and selection reason (shown with the scan).
    metrics.referencePhotos = JSON.stringify(references.map((r) => ({ image: r.image, page: r.page, reason: r.reason }))).slice(0, 20000);
  }

  lap("urlscan");
  // 3. Search APIs (only when credentials exist)
  let searchHits = 0;
  const pendingSearch: PendingSearch[] = [];
  // 3a. Photo search with Cloud Vision web detection and Google Lens exact matches (own per-scan and monthly caps,
  // outside the shared paid-request limit). Discovery only: every hit is verified by our own photo check in step 4b.
  // A photo this provider searched for this brand recently is skipped (incremental scanning).
  // Runs while the DataForSEO search tasks wait (step 3): started after the search, it was starved by that wait and
  // skipped for lack of time in production scans. Both only add to the store; every hit is verified in step 4b.
  const photoSearch = async () => {
    const startedAt = Date.now();
    const visualSearched: string[] = [];
    const visualTimeShort = visualOn && references.length > 0 && timeLeft() < 240_000;
    if (visualTimeShort) metrics.visualSearchSkipped = `less than 4 minutes left in this scan (${Math.round(timeLeft() / 1000)} s): photo search waits for the next scan`;
    if (visualOn && references.length && !visualTimeShort) {
      const recent = new Set(opts.visualSearchedRecently ?? []);
      const used = opts.visualMonthUsed ?? {};
      const providers = [
        { id: "google_vision", on: visionConfigured(), perScan: Number(process.env.VISION_IMAGES_PER_SCAN ?? 12), monthly: Number(process.env.VISION_MONTHLY_MAX ?? 1000) },
        { id: "serpapi_lens", on: lensConfigured(), perScan: Number(process.env.LENS_IMAGES_PER_SCAN ?? 12), monthly: Number(process.env.LENS_MONTHLY_MAX ?? 250) },
      ];
      for (const pr of providers.filter((x) => x.on)) {
        const allowed = Math.max(0, Math.min(pr.perScan, pr.monthly - (used[pr.id] ?? 0)));
        budget.setProviderCap(pr.id, allowed);
        const images = references.map((r) => r.image).filter((u) => !recent.has(`${pr.id}|${u}`)).slice(0, allowed);
        const counts: Record<string, number> = {};
        let errors = 0;
        let firstError = "";
        let stopped = "";
        await mapLimit(images, 4, async (image) => {
          if (stopped) return;
          try {
            const hits =
              pr.id === "google_vision"
                ? await visionWebDetection(image, budget).then((v) => {
                    for (const [k, n] of Object.entries(v.counts)) counts[k] = (counts[k] ?? 0) + n;
                    return v.hits;
                  })
                : await lensExactMatches(image, budget, { maxHits: Number(process.env.LENS_HITS_PER_IMAGE ?? 60) });
            visualSearched.push(`${pr.id}|${image}`);
            for (const h of hits) {
              counts[h.match] = (counts[h.match] ?? 0) + 1;
              const c = upsert(store, brand.id, h.url, { source: h.source, query: image, at: now(), detail: `${h.match}${h.imageUrl ? ` ${h.imageUrl}` : ""}`.slice(0, 300) }, {
                title: h.title, imageUrl: h.imageUrl, seller: h.seller, price: h.price, currency: h.currency,
              });
              // Keep the provider's copy of the image for verification when the page itself cannot be read.
              if (c && h.imageUrl && !c.imageUrl) c.imageUrl = h.imageUrl;
            }
            searchHits += hits.length;
          } catch (e) {
            if (e instanceof BudgetExceeded) stopped = e.message;
            else {
              errors++;
              firstError ||= (e as Error).message.slice(0, 200);
              budget.error(pr.id);
            }
          }
        });
        const skippedRecent = references.length - references.filter((r) => !recent.has(`${pr.id}|${r.image}`)).length;
        metrics[`visual_${pr.id}`] =
          `${images.length} photos searched (cap ${allowed}: ${pr.perScan}/scan, ${pr.monthly}/month, ${used[pr.id] ?? 0} used this month; ${skippedRecent} searched recently)` +
          `; results ${Object.entries(counts).map(([k, n]) => `${n} ${k}`).join(", ") || "none"}` +
          (errors ? `; ${errors} failed, first: ${firstError}` : "") +
          (stopped ? `; stopped: ${stopped}` : "");
      }
    } else if (!visualTimeShort && opts.search !== false && opts.visualSearch !== false) {
      metrics.visualSearchSkipped = !(visionConfigured() || lensConfigured()) ? "no GOOGLE_VISION_API_KEY / SERPAPI_KEY configured (or switched off)" : "no reference photos";
    }
    if (visualSearched.length) metrics.visualSearched = JSON.stringify(visualSearched).slice(0, 20000);
    metrics.photoSearchSec = Math.round((Date.now() - startedAt) / 1000);
  };
  const photoSearchRun = photoSearch().catch((e) => {
    metrics.visualSearchError = (e as Error).message.slice(0, 300);
  });
  if (opts.search !== false && dataForSeoConfigured()) {
    const entered = enteredPhotos.length;
    photoPlan = { entered, site: sitePhotos.length };
    const qkey = (q: SearchQuery) => `${q.source}|${q.country}|${q.language}|${q.q}`;
    const carried = (opts.pendingSearch ?? []).filter((p) => Date.now() - Date.parse(p.postedAt) < PENDING_SEARCH_MAX_AGE_MS);
    const carriedKeys = new Set(carried.map((p) => qkey(p.query)));
    // Already-paid tasks first (one check each, no new charge), then new queries that are not already pending.
    const work: { q: SearchQuery; taskId?: string; postedAt?: string }[] = [
      ...carried.map((p) => ({ q: p.query, taskId: p.taskId, postedAt: p.postedAt })),
      ...planQueries(brand, Math.max(0, limits.maxPaidRequests - reservedPaid), sitePhotos).filter((q) => !carriedKeys.has(qkey(q))).map((q) => ({ q })),
    ];
    const imageQueries = work.filter((w) => w.q.source === "dataforseo_search_by_image" && !w.taskId).length;
    metrics.photoSearches = `${imageQueries} (${photoPlan.entered} entered, ${photoPlan.site} from the official site)`;
    // Queued tasks take minutes and mostly wait at DataForSEO: post them all at once and share one deadline, so the
    // search phase never takes longer than searchWaitMs however many queries there are (a cron run has a hard limit).
    // Tasks not ready by the deadline are deferred to the next scan without paying again.
    let stoppedBy: string | undefined;
    let collected = 0;
    const searchErrors: string[] = [];
    const deadline = Date.now() + (opts.searchWaitMs ?? 600_000);
    await mapLimit(work, 20, async ({ q, taskId, postedAt }) => {
      if (stoppedBy) return;
      const startedAt = now();
      try {
        const hits = await runSearch(q, budget, { taskId, maxWaitMs: taskId ? 0 : Math.max(0, deadline - Date.now()) });
        if (taskId) collected++;
        searchHits += hits.length;
        for (const h of hits) {
          upsert(store, brand.id, h.url, { source: h.source, query: h.query, at: now() }, {
            title: h.title, description: h.description, imageUrl: h.imageUrl, seller: h.seller, price: h.price, currency: h.currency, externalId: h.externalId,
          });
          // A social post or profile that names a web shop: that shop is inspected like any search-found page.
          if (isWithinDomains(registrableDomain(h.url) ?? "", SOCIAL_DOMAINS)) {
            for (const d of linkedDomains(`${h.title ?? ""} ${h.description ?? ""}`)) {
              if (isWithinDomains(d, [...brand.officialDomains, ...brand.authorizedDomains, ...PLATFORM_DOMAINS])) continue;
              upsert(store, brand.id, `https://${d}/`, { source: h.source, query: h.query, at: now(), detail: `named in social result ${h.url}`.slice(0, 300) });
            }
          }
        }
      } catch (e) {
        if (e instanceof BudgetExceeded) stoppedBy = e.message;
        else if (e instanceof SearchDeferred) pendingSearch.push({ query: q, taskId: e.taskId, postedAt: postedAt ?? startedAt });
        else {
          budget.error("dataforseo");
          searchErrors.push(`${q.source}: ${(e as Error).message}`.slice(0, 300));
          opts.log?.(`search failed: ${q.source} ${q.q}: ${(e as Error).message}`);
        }
      }
    });
    if (stoppedBy) metrics.searchStoppedBy = stoppedBy;
    if (carried.length) metrics.searchCollectedFromEarlierScan = `${collected} of ${carried.length}`;
    const expired = (opts.pendingSearch?.length ?? 0) - carried.length;
    if (expired) metrics.searchExpired = expired;
    if (pendingSearch.length) metrics.searchDeferred = `${pendingSearch.length} still running at DataForSEO; collected by the next scan`;
    // Surface failures in the scan metrics so operators see them without server logs.
    if (searchErrors.length) metrics.searchErrors = `${searchErrors.length} failed; first: ${searchErrors[0]}`;
  } else {
    metrics.searchSkipped = opts.search === false ? "disabled for this scan" : "no DATAFORSEO_LOGIN/PASSWORD configured";
    pendingSearch.push(...(opts.pendingSearch ?? [])); // keep paid tasks for a later scan that does search
  }
  lap("search");
  await photoSearchRun;
  metrics.searchHits = searchHits;

  lap("photoSearch");
  // 3a'. Reverse IP from sites an earlier scan judged strongly suspicious: other domains on the same (non-shared)
  // server enter as ordinary domain candidates and are inspected and scored on their own. Bounded: depth 1, a few IPs.
  if (opts.reverseIp !== false && opts.search !== false) {
    budget.setProviderCap("hackertarget_reverse_ip", Number(process.env.REVERSE_IP_PER_SCAN ?? 3));
    const rip = await reverseIpStep(brand, store, budget, (domain, ip, seed) => {
      if (isWithinDomains(domain, [...brand.officialDomains, ...brand.authorizedDomains, ...PLATFORM_DOMAINS])) return false;
      const before = store.size;
      upsert(store, brand.id, `https://${domain}/`, { source: "reverse_ip", query: ip, at: now(), detail: `same server as ${seed}` });
      return store.size > before;
    }).catch((e) => ({ seeds: 0, lookedUp: [], skipped: [], added: 0, errors: [(e as Error).message.slice(0, 160)] }));
    if (rip.seeds)
      metrics.reverseIp = `${rip.lookedUp.length} IPs looked up from ${rip.seeds} suspicious sites, ${rip.added} new domains${rip.skipped.length ? `; skipped ${rip.skipped.join(", ")}` : ""}${rip.errors.length ? `; ${rip.errors.join("; ")}` : ""}`;
  }

  lap("reverseIp");
  // 3b. Meta Ad Library: active ads reaching the EU (or the brand's countries) that name the brand (free, token needed).
  if (opts.search !== false && metaAdsConfigured()) {
    try {
      const ads = await searchMetaAds(brand, budget);
      metrics.metaAds = ads.length;
      let linked = 0;
      let own = 0;
      const brandSites = [...brand.officialDomains, ...brand.authorizedDomains];
      for (const ad of ads) {
        // The brand's own ads (every link goes to its own or authorized sites) are not stored: EU-wide they are hundreds.
        if (ad.linkDomains.length && ad.linkDomains.every((d) => isWithinDomains(d, brandSites))) {
          own++;
          continue;
        }
        const at = now();
        const found = upsert(store, brand.id, ad.url, { source: "meta_ad_library", query: ad.query, at, detail: ad.linkDomains.length ? `links to: ${ad.linkDomains.join(", ")}` : undefined }, {
          title: ad.title, description: ad.text, seller: ad.advertiser, externalId: ad.adId,
        });
        // What the ad shows now (refreshed every scan): shown in ops and, once shared, in the portal.
        if (found)
          found.ad = { advertiser: ad.advertiser, pageId: ad.pageId, startedAt: ad.startedAt, platforms: ad.platforms, bodies: ad.bodies, linkTitles: ad.linkTitles, linkDomains: ad.linkDomains, lastSeen: at };
        // The shop the ad sends people to is inspected like a lookalike domain.
        for (const d of ad.linkDomains) {
          if (isWithinDomains(d, [...brand.officialDomains, ...brand.authorizedDomains]) || isWithinDomains(d, PLATFORM_DOMAINS)) continue;
          if (upsert(store, brand.id, `https://${d}/`, { source: "meta_ad_library", query: ad.query, at, detail: `linked from ad ${ad.adId} by ${ad.advertiser}`.slice(0, 300) })) linked++;
        }
      }
      metrics.metaAdLinkedDomains = linked;
      metrics.metaOwnAdsSkipped = own;
    } catch (e) {
      if (e instanceof BudgetExceeded) throw e;
      metrics.metaAdsError = (e as Error).message.slice(0, 300);
      opts.log?.(`meta ad library failed: ${(e as Error).message}`);
    }
  } else if (!metaAdsConfigured()) metrics.metaAdsSkipped = "no META_AD_LIBRARY_TOKEN configured";

  // 3c. Google Ads Transparency (DataForSEO, normal priority = cheapest): advertiser accounts named like the brand.
  // Runs while domains are inspected; collected before assessment. Ads by suspicious domains are checked in step 5.
  const advertiserStep = googleAdsOn ? findGoogleAdvertisers(brand, budget).catch((e) => e as Error) : undefined;

  lap("ads");
  // 4. Enrich + inspect domain-level candidates (incremental: skip if inspected in last 24h)
  const isListing = (c: Candidate) => isWithinDomains(c.registrableDomain, PLATFORM_DOMAINS);
  // Lookalike domains, feed matches and shops linked from ads are inspected at their home page.
  const isDomainSrc = (c: Candidate) => c.provenance.some((p) => DOMAIN_SOURCES.has(p.source) || (p.source === "meta_ad_library" && !isListing(c)));
  const listings = [...store.values()].filter((c) => !isDomainSrc(c) && isListing(c));
  // Pages stored by an older page extractor are inspected once more.
  const oldFormat = (c: Candidate) => c.retrieval === "retrieved" && c.page !== undefined && c.page.extractor !== PAGE_EXTRACTOR;
  const fresh = (c: Candidate) =>
    !opts.reinspect && !oldFormat(c) && c.inspectedAt !== undefined && Date.now() - Date.parse(c.inspectedAt) < 86_400_000;
  // Search-found web pages (not marketplaces): inspect the found URL itself. At most MAX_WEB_FETCHES fetches per scan,
  // most relevant first: pages whose host or search title carries the brand, then pages found by an official photo, then
  // never-inspected pages (newest first), then stale ones. Pages of the brand's own sites (known from earlier scans) go
  // last; known retailers are assessed without a fetch. Pages over the cap get an explicit "not inspected" assessment.
  const allWeb = [...store.values()].filter((c) => !isDomainSrc(c) && !isListing(c) && !isWithinDomains(c.registrableDomain, brand.officialDomains));
  const ownSites = new Set(
    [...store.values()].filter((c) => c.assessment && ["official", "authorized_or_brand_owned"].includes(c.assessment.category)).map((c) => c.registrableDomain),
  );
  const retailer = (c: Candidate) => isWithinDomains(c.registrableDomain, KNOWN_RETAILERS);
  // Domains an earlier scan read and found to be an ordinary business (reseller, resale, coupon site, unrelated).
  const settled = new Set(
    [...store.values()]
      .filter((c) => c.retrieval === "retrieved" && c.assessment && SETTLED_CATEGORIES.includes(c.assessment.category))
      .map((c) => c.registrableDomain),
  );
  const rank = (c: Candidate) => inspectionRank(c, brand, ownSites, settled);
  const toFetch = fetchOrder(
    allWeb.filter((c) => !fresh(c) && !retailer(c)),
    rank,
  ).slice(0, MAX_WEB_FETCHES);
  const fetchNow = new Set(toFetch);
  const webHits = allWeb.filter((c) => fetchNow.has(c) || c.inspectedAt !== undefined || retailer(c));
  const deferredWeb = allWeb.filter((c) => !webHits.includes(c));
  const capReason = `over the cap of ${MAX_WEB_FETCHES} page fetches in this scan; a later scan inspects it`;
  // A CT scan inspects only its new domains: stored web pages keep their facts and assessment untouched.
  const only = opts.inspectOnly ? new Set(opts.inspectOnly) : undefined;
  for (const c of only ? [] : deferredWeb) {
    c.retrieval = "not_inspected";
    c.skipReason = capReason;
    c.assessment = deferredAssessment(c, capReason);
  }
  const officialHits = [...store.values()].filter((c) => !isDomainSrc(c) && isWithinDomains(c.registrableDomain, brand.officialDomains));
  const domainCands = only
    ? [...store.values()].filter((c) => isDomainSrc(c) && only.has(c.registrableDomain))
    : [...store.values()].filter(isDomainSrc).concat(webHits);
  const fetchTarget = (c: Candidate, scheme: "https" | "http") =>
    isDomainSrc(c) ? `${scheme}://${c.host}/` : c.url.replace(/^https?:/, `${scheme}:`);
  metrics.marketplaceListings = listings.length;
  metrics.searchWebPagesInspected = toFetch.length;
  if (deferredWeb.length) {
    const risky = deferredWeb.filter((c) => rank(c) === 0).length;
    metrics.searchWebPagesWaiting = `${deferredWeb.length} new pages over the cap of ${MAX_WEB_FETCHES} (${risky} on brand-named hosts); inspected by the next scan`;
  }
  let skippedFresh = 0;
  await mapLimit(domainCands, 6, async (c) => {
    // Previously inspected web pages that did not make this scan's fetch list keep their stored facts.
    if (fresh(c) || (!isDomainSrc(c) && !fetchNow.has(c))) {
      skippedFresh++;
      return;
    }
    // The last page with real content survives a later fetch that fails, is blocked or finds no DNS.
    const prevGood = isGoodPage(c.page) ? { ...c.page, seenAt: c.inspectedAt ?? c.lastSeen } : undefined;
    c.inspectedAt = now();
    delete c.skipReason;
    // Facts read from urlscan's rendered page survive a later scan in which the site blocks us again.
    const rendered = c.page?.via === "urlscan" ? c.page : undefined;
    try {
      const a = (await resolve(c.host, "A", budget)) ?? [];
      const mx = ((await resolve(c.registrableDomain, "MX", budget)) ?? []).length > 0;
      const rd = await rdapDomain(c.registrableDomain, budget);
      c.domain = { resolves: a.length > 0, a: a.slice(0, 4), mx, registeredAt: rd.registeredAt, registrar: rd.registrar, registrarAbuseEmail: rd.registrarAbuseEmail, rdapStatus: rd.status, eppStatus: rd.eppStatus };
      if (a.length === 0) {
        c.retrieval = "unavailable";
        if (prevGood) c.page = undefined;
        return;
      }
      const reason = (e: Error) => (e instanceof UnsafeUrlError ? `unsafe: ${e.message}` : fetchErrorReason(e));
      let res = await safeFetch(fetchTarget(c, "https"), budget).catch((e) => e as Error);
      let httpsError: string | undefined;
      if (res instanceof Error && !(res instanceof UnsafeUrlError)) {
        httpsError = reason(res);
        if (httpsError.startsWith("tls")) res = await safeFetch(fetchTarget(c, "https"), budget, { allowInvalidTls: true }).catch((e) => e as Error);
        if (res instanceof Error) res = await safeFetch(fetchTarget(c, "http"), budget).catch((e) => e as Error);
      }
      if (res instanceof Error) {
        c.retrieval = "unavailable";
        c.page = { finalUrl: c.url, httpStatus: 0, redirectChain: [], bytes: 0, contentHash: "", brandMentions: 0, officialLinks: 0, shopSignals: [], discountSignals: [], parkedSignals: [], otherBrandsHint: 0, prices: [], imageUrls: [], inactiveSignals: [], error: httpsError ? `https ${httpsError}; http ${reason(res)}` : reason(res) };
        return;
      }
      c.page = inspectHtml(res.body, { finalUrl: res.finalUrl, status: res.status, chain: res.chain, bytes: res.bytes }, brand);
      c.retrieval = res.status < 400 ? "retrieved" : "unavailable";
      c.title = c.page.title ?? c.title;
      c.description = c.page.description ?? c.description;
      (c as Candidate & { _text?: string })._text = visibleText(res.body);
    } catch (e) {
      if (e instanceof BudgetExceeded) {
        c.retrieval = "not_inspected";
        c.skipReason = `budget stop: ${e.message}`;
        return;
      }
      c.retrieval = "unavailable";
    } finally {
      if (rendered && c.retrieval !== "retrieved" && c.domain?.resolves) {
        c.page = rendered;
        c.retrieval = "retrieved";
      }
      if (isGoodPage(c.page) && c.retrieval === "retrieved") delete c.lastGoodPage;
      else if (prevGood) c.lastGoodPage = prevGood;
    }
  });
  metrics.skippedAlreadyInspected = skippedFresh;

  // 4a. Brand-named sites we cannot read now (blocked, bot check, no content, gone) and never read before: the latest
  // public archive capture stands in as dated earlier evidence. Free, at most 15 per scan, never replaces a live page.
  const needArchive = domainCands
    .filter((c) => c.domain && !isGoodPage(c.page) && !c.lastGoodPage && matchesBrandToken(c.host, brand.domainTokens) !== null)
    .filter((c) => !isWithinDomains(c.registrableDomain, [...brand.officialDomains, ...brand.authorizedDomains, ...brand.officialLinked]))
    .slice(0, 15);
  let archived = 0;
  await mapLimit(needArchive, 3, async (c) => {
    try {
      const snap = await waybackLatest(c.host, budget);
      if (!snap) return;
      const res = await safeFetch(snap.rawUrl, budget);
      if (res.status >= 400) return;
      const original = snap.url.replace(/^https?:\/\/web\.archive\.org\/web\/\d{14}\//, "");
      const p = inspectHtml(res.body, { finalUrl: /^https?:\/\//.test(original) ? original : c.url, status: 200, chain: [], bytes: res.bytes }, brand);
      if (!isGoodPage(p)) return;
      const t = snap.timestamp;
      c.lastGoodPage = { ...p, via: "archive", seenAt: `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}T${t.slice(8, 10)}:${t.slice(10, 12)}:00Z` };
      archived++;
    } catch (e) {
      if (e instanceof BudgetExceeded) throw e;
    }
  });
  if (needArchive.length) metrics.archiveCopiesRead = `${archived} of ${needArchive.length} unreadable brand-named sites`;

  // Market price reference: similar Shopping/Amazon offers from this scan (no extra requests).
  const offers: MarketOffer[] = listings
    .filter((l) => l.price !== undefined && l.price > 0 && (!l.currency || l.currency === "EUR") && l.title)
    .map((l) => ({ title: l.title as string, price: l.price as number, seller: `${l.seller ?? ""} ${l.registrableDomain}` }));
  let pricesCompared = 0;
  for (const c of domainCands) {
    if (c.page?.products?.length) pricesCompared += comparePrices(c.page.products, offers, [brand.name, ...brand.aliases], c.registrableDomain, brand.products);
  }
  metrics.marketOffers = offers.length;
  if (pricesCompared) metrics.productsComparedWithMarket = pricesCompared;

  lap("inspect");
  // 4b. Google image search is discovery only: it also returns pages with merely similar pictures. Every page it found
  // is compared with the official photo (free; image fetches via safeFetch, deterministic hashes). Inspected pages use
  // their images; marketplace listings, social posts and pages not inspected in this scan get one light fetch. A page
  // that cannot be read stays "unverifiable" and earns no photo points. Once per candidate, at most MAX_PHOTO_CHECKS.
  const photoCands = (only ? domainCands : [...domainCands, ...listings, ...deferredWeb]).filter((c) => foundByPhoto(c) && !c.photoCheck);
  const verdicts: Record<string, number> = {};
  // SSCD second stage (images the hashes rejected), bounded per scan; official descriptors computed once.
  let sscdLeft = MAX_SSCD_CHECKS;
  const officialSscd = new Map<string, Promise<Float32Array | undefined>>();
  const sscdFor = (photo: string) => () => {
    if (sscdLeft <= 0 || timeLeft() < 120_000) return Promise.resolve(undefined);
    sscdLeft--;
    let e = officialSscd.get(photo);
    if (!e) {
      e = sscdUrl(photo, budget);
      officialSscd.set(photo, e);
    }
    return e;
  };
  const bestOf = async (photos: string[], images: string[], max?: number) => {
    let best: PhotoCheck | undefined;
    for (const photo of [...new Set(photos)].slice(0, 3)) {
      const official = await officialPrint(photo);
      if (!official) continue;
      const check = await checkPagePhoto(official, images, budget, { officialImage: photo, maxImages: max, officialSscd: sscdFor(photo) }).catch(() => undefined);
      if (!check) continue;
      if (!best || check.matched || (!best.matched && (check.bestDistance ?? 64) + (check.bestPDistance ?? 64) < (best.bestDistance ?? 64) + (best.bestPDistance ?? 64))) best = check;
      if (check.matched) break;
    }
    return best;
  };
  // First the provider's copy of the matching image (Lens thumbnail, Vision image): one small image, and it works for
  // pages that block us. A match says the provider saw the official photo on that page; the page itself is still
  // inspected where possible.
  const withProviderImage = photoCands.filter((c) => c.imageUrl && c.provenance.some((p) => isPhotoSource(p.source))).slice(0, MAX_PROVIDER_IMAGE_CHECKS);
  let skippedForTime = 0;
  await mapLimit(withProviderImage, 6, async (c) => {
    if (timeLeft() < 90_000) {
      skippedForTime++;
      return;
    }
    const photos = c.provenance.filter((p) => isPhotoSource(p.source)).map((p) => p.query);
    const best = await bestOf(photos, [c.imageUrl as string], 1);
    if (best?.matched) {
      c.photoCheck = { ...best, source: "provider_image" };
      verdicts[`${best.verdict} (provider image)`] = (verdicts[`${best.verdict} (provider image)`] ?? 0) + 1;
    } else {
      // Counted too, so the outcomes add up to the checks: the page itself is checked next where the cap allows.
      const k = best ? "no match (provider image)" : "unreadable (provider image)";
      verdicts[k] = (verdicts[k] ?? 0) + 1;
    }
  });
  const toCheck = photoCands.filter((c) => !c.photoCheck).slice(0, MAX_PHOTO_CHECKS);
  await mapLimit(toCheck, 6, async (c) => {
    if (timeLeft() < 90_000) {
      skippedForTime++;
      return;
    }
    const photos = c.provenance.filter((p) => isPhotoSource(p.source)).map((p) => p.query);
    const inspectedImages = c.retrieval === "retrieved" && !isListing(c) ? (c.page?.imageUrls ?? []) : [];
    const images = inspectedImages.length ? inspectedImages : await fetchPageImages(c.url, budget);
    const source = inspectedImages.length ? "inspection" : "photo_check";
    const best = images?.length ? await bestOf(photos, images) : undefined;
    c.photoCheck = { ...(best ?? { matched: false, verdict: "unverifiable", compared: 0, checkedAt: new Date().toISOString(), officialImage: photos[0] }), source };
    const v = c.photoCheck.verdict ?? "unverifiable";
    verdicts[v] = (verdicts[v] ?? 0) + 1;
  });
  if (skippedForTime) metrics.photoChecksSkipped = `${skippedForTime} photo checks skipped: under 90 s left in this scan (stay unverified; next scan checks them)`;
  if (MAX_SSCD_CHECKS - sscdLeft) metrics.sscdChecks = `${MAX_SSCD_CHECKS - sscdLeft} of max ${MAX_SSCD_CHECKS}`;
  if (toCheck.length || withProviderImage.length) metrics.photoChecks = photoCheckSummary(withProviderImage.length, toCheck.length, skippedForTime, verdicts);
  // Per site: how many different official photos it was verified to show (copies of one photo count once).
  const photosPerSite = new Map<string, Set<string>>();
  for (const c of [...domainCands, ...listings, ...deferredWeb])
    if (c.photoCheck?.matched && c.photoCheck.officialImage) photosPerSite.set(c.registrableDomain, (photosPerSite.get(c.registrableDomain) ?? new Set()).add(c.photoCheck.officialImage));
  if (photosPerSite.size)
    metrics.sitesShowingOfficialPhotos = [...photosPerSite]
      .sort((a, b) => b[1].size - a[1].size)
      .map(([d, set]) => `${d}: ${set.size}`)
      .join(", ")
      .slice(0, 500);

  lap("photoCheck");
  // 5. Deterministic assessment; historical context for non-official candidates; re-assess
  for (const c of domainCands) c.assessment = assessDomainCandidate(c, brand);
  const needHistory = domainCands.filter((c) => (c.assessment?.score ?? 0) >= 10 && c.domain && !c.domain.archivedSnapshot);
  await mapLimit(needHistory.slice(0, 40), 3, async (c) => {
    if (timeLeft() < 90_000) return; // archive history is context; the next scan fills it in
    const snap = await waybackSnapshot(c.registrableDomain, budget).catch(() => undefined);
    if (snap && c.domain) c.domain.archivedSnapshot = snap;
  });
  shareDomainFacts(domainCands);
  // First pass without relationship hints (stored ones are from an earlier scan): related sites' own fraud evidence
  // must not include the relation it is about to create.
  for (const c of domainCands) {
    c.clusterHints = undefined;
    c.assessment = assessDomainCandidate(c, brand);
  }
  // A CT scan inspects only its new domains but links them to every stored site (shared ids, kits, campaigns).
  const hints = clusterHints(only ? [...new Set([...domainCands, ...[...store.values()].filter((c) => isDomainSrc(c) && c.page)])] : domainCands);
  for (const c of domainCands) {
    c.clusterHints = hints.get(c.id);
    c.assessment = assessDomainCandidate(c, brand);
  }
  if (advertiserStep) {
    const r = await advertiserStep;
    // A budget stop only skips this check: the scan keeps everything else it found.
    if (r instanceof BudgetExceeded) metrics.googleAdsStoppedBy = r.message;
    else if (r instanceof Error) metrics.googleAdsError = r.message.slice(0, 300);
    else {
      metrics.googleAdvertisers = r.found;
      for (const a of r.named) {
        const found = upsert(store, brand.id, adsTransparencyAdvertiserUrl(a.advertiserId), { source: "dataforseo_google_ads", query: brand.name, at: now() }, { title: a.name, seller: a.name, externalId: a.advertiserId });
        if (found) {
          found.googleAds = adsFacts([a], r.creatives.filter((x) => x.advertiserId === a.advertiserId));
          listings.push(found);
        }
      }
      metrics.googleAdvertisersNamed = r.named.length;
    }
  }
  for (const c of listings) {
    c.listing = listingFacts(c);
    c.assessment = assessListing(c, brand);
  }
  const duplicateListings = markDuplicateListings(listings) + markDuplicateSocial(listings);
  if (duplicateListings) metrics.duplicateListings = duplicateListings;
  for (const c of officialHits) c.assessment = { category: "official", score: 0, signals: ["official domain"], missingEvidence: [], nextStep: "none" };
  const queue = [...domainCands, ...listings].filter((c) => (c.assessment?.score ?? 0) >= 30).sort((a, b) => (b.assessment?.score ?? 0) - (a.assessment?.score ?? 0));
  // Google ads run by the most suspicious sites (max 3 domains per scan, one task each).
  if (googleAdsOn) {
    const targets = [...new Map(queue.filter((c) => (c.assessment?.score ?? 0) >= 60 && !isWithinDomains(c.registrableDomain, PLATFORM_DOMAINS)).map((c) => [c.registrableDomain, c])).values()].slice(0, 3);
    let withAds = 0;
    await mapLimit(targets, 3, async (c) => {
      try {
        const ads = await googleAds({ domain: c.registrableDomain }, budget, { maxWaitMs: 240000 });
        const advertisers = [...new Map(ads.map((x) => [x.advertiserId, { advertiserId: x.advertiserId, name: x.advertiser, verified: x.verified }])).values()];
        for (const d of domainCands.filter((x) => x.registrableDomain === c.registrableDomain)) {
          d.googleAds = adsFacts(advertisers, ads);
          d.assessment = assessDomainCandidate(d, brand);
        }
        if (ads.length) withAds++;
      } catch (e) {
        if (e instanceof BudgetExceeded) metrics.googleAdsStoppedBy = e.message;
        else metrics.googleAdsDomainError = (e as Error).message.slice(0, 300);
      }
    });
    if (targets.length) metrics.googleAdsDomainsChecked = targets.length;
    metrics.googleAdsDomainsWithAds = withAds;
  }
  await mapLimit(queue.slice(0, 25), 4, async (c) => {
    const ip = c.domain?.a[0];
    if (ip && /^\d+\.\d+\.\d+\.\d+$/.test(ip)) {
      const info = await rdapIp(ip, budget).catch(() => ({}) as IpInfo);
      if (c.domain) Object.assign(c.domain, { ipNetwork: info.network, ipCountry: info.country, hostAbuseEmail: info.abuseEmail, hostAbuseForm: info.abuseForm });
    }
  });
  // Shop details (KvK, VAT, contact mail domain, payment methods, returns) for domains in the queue:
  // the page itself plus up to 2 of its contact/imprint pages, once per domain. Free, bounded, via safeFetch.
  const shopFactsByDomain = new Map<string, Promise<ShopFacts>>();
  let contactPagesFetched = 0;
  await mapLimit(queue.slice(0, 25).filter((c) => c.page && !c.page.error && c.retrieval === "retrieved"), 3, async (c) => {
    const page = c.page as NonNullable<Candidate["page"]>;
    let pending = shopFactsByDomain.get(c.registrableDomain);
    if (!pending) {
      pending = (async () => {
        const pages: { url: string; text: string }[] = [];
        const own = (c as Candidate & { _text?: string })._text;
        if (own) pages.push({ url: page.finalUrl, text: own });
        for (const link of (page.contactLinks ?? []).slice(0, 2)) {
          const res = await safeFetch(link, budget).catch(() => null);
          if (res && res.status < 400) {
            contactPagesFetched++;
            pages.push({ url: res.finalUrl, text: visibleText(res.body) });
          }
        }
        return extractShopFacts(pages);
      })();
      shopFactsByDomain.set(c.registrableDomain, pending);
    }
    page.shopFacts = await pending.catch(() => undefined);
  });
  if (contactPagesFetched) metrics.contactPagesFetched = contactPagesFetched;
  // Merchant details can identify an established reseller: re-assess the domains whose details were just read.
  for (const c of queue.slice(0, 25)) if (c.page?.shopFacts && domainCands.includes(c)) c.assessment = assessDomainCandidate(c, brand);

  let aiCalls = 0;
  const aiErrors: string[] = [];
  if (aiConfigured()) {
    // Four at a time (one by one took 2-3 minutes of the scan for 20 calls); none started in the last 45 s of the scan,
    // so the results are still saved before the function's hard limit.
    let stop = false;
    let skippedForTime = 0;
    await mapLimit(queue.slice(0, limits.maxAiCalls), 4, async (c) => {
      if (stop) return;
      if (timeLeft() < 45_000) {
        skippedForTime++;
        return;
      }
      try {
        c.ai = await classifyCandidate(c, brand, (c as Candidate & { _text?: string })._text ?? "", budget, opts.cacheDir);
        if (c.ai) aiCalls++;
      } catch (e) {
        if (e instanceof BudgetExceeded) {
          stop = true;
          return;
        }
        aiErrors.push(e instanceof AiCallFailed ? e.message : `unexpected: ${(e as Error).message.slice(0, 200)}`);
        // The same error on the first 3 calls (bad key, unknown model, no credit) will not fix itself: stop paying for it.
        if (aiErrors.length >= 3 && aiCalls === 0 && new Set(aiErrors).size === 1) stop = true;
      }
    });
    if (skippedForTime) metrics.aiSkippedForTime = `${skippedForTime} AI assessments skipped: under 45 s left in this scan (next scan assesses them)`;
    if (aiErrors.length) metrics.aiErrors = `${aiErrors.length} failed; first: ${aiErrors[0]}`;
  } else metrics.aiSkipped = "no AI_API_KEY/AI_MODEL configured";
  metrics.aiCalls = aiCalls;
  for (const c of store.values()) delete (c as Candidate & { _text?: string })._text;

  lap("assess");
  // 6. Metrics + output. Every candidate gets a lane; nothing leaves the scan without an assessment or a reason.
  const all = [...store.values()];
  for (const c of all) if (c.assessment) c.assessment.lane = laneOf(c);
  const count = (f: (c: Candidate) => boolean) => all.filter(f).length;
  metrics.funnel = JSON.stringify({
    candidates: all.length,
    fetched: count((c) => c.inspectedAt !== undefined && c.retrieval !== "not_inspected"),
    blockedOrBotCheck: count((c) => Boolean(c.page?.challengeSignals?.length) || [401, 403, 406, 429, 503].includes(c.page?.httpStatus ?? 0)),
    fetchFailed: count((c) => Boolean(c.page?.error)),
    notInspected: count((c) => c.retrieval === "not_inspected"),
    unassessed: count((c) => !c.assessment),
    duplicateListings,
    lanes: all.reduce<Record<string, number>>((m, c) => {
      const k = c.assessment?.lane ?? "none";
      m[k] = (m[k] ?? 0) + 1;
      return m;
    }, {}),
  });
  const byCat: Record<string, number> = {};
  for (const c of all) {
    const k = c.assessment?.category ?? "unassessed";
    byCat[k] = (byCat[k] ?? 0) + 1;
  }
  Object.assign(metrics, {
    uniqueCandidates: all.length,
    uniqueRegistrableDomains: new Set(all.map((c) => c.registrableDomain)).size,
    retrieved: all.filter((c) => c.retrieval === "retrieved").length,
    unavailable: all.filter((c) => c.retrieval === "unavailable").length,
    notInspected: all.filter((c) => c.retrieval === "not_inspected" || c.retrieval === "discovered").length,
    reviewQueue: queue.filter((c) => (c.assessment?.score ?? 0) >= 30).length,
    byCategory: JSON.stringify(byCat),
    durationSec: Math.round((Date.now() - t0) / 1000),
    stepSeconds: JSON.stringify(steps),
  });
  return { metrics, candidates: all, reviewQueue: queue.filter((c) => (c.assessment?.score ?? 0) >= 30), pendingSearch };
}

/** Paid tasks one scan may use for Google Ads: advertisers + their ads + 3 suspicious domains. */
export const GOOGLE_ADS_TASKS = 5;

const adsFacts = (advertisers: GoogleAdvertiser[], creatives: GoogleAdCreative[]): GoogleAdsFacts => ({
  advertisers: advertisers.map((a) => ({ id: a.advertiserId, name: a.name, verified: a.verified, approxAds: a.approxAds, location: a.location })),
  creatives: creatives.slice(0, 10).map(({ advertiserId, creativeId, url, format, previewImage, firstShown, lastShown }) => ({ advertiserId, creativeId, url, format, previewImage, firstShown, lastShown })),
  checkedAt: new Date().toISOString(),
});

/** Advertiser accounts whose name contains the brand name (at most 25) and their first 40 ads: two normal-priority tasks. */
export async function findGoogleAdvertisers(brand: BrandProfile, budget: Budget) {
  const all = await googleAdvertisers(brand.name, budget, { maxWaitMs: 240000 });
  const named = [...new Map(all.filter((a) => advertiserNamesBrand(a.name, brand)).map((a) => [a.advertiserId, a])).values()].slice(0, 25);
  const creatives = named.length ? await googleAds({ advertiserIds: named.map((a) => a.advertiserId) }, budget, { maxWaitMs: 240000 }) : [];
  return { found: all.length, named, creatives };
}

/**
 * Re-run the deterministic assessment on stored candidates with the current rules, without any network call
 * (benchmark: compare rule changes on identical inputs). Mirrors the assessment steps of runDiscovery.
 */
export function reassessCandidates(cands: Candidate[], brand: BrandProfile): Candidate[] {
  const isListing = (c: Candidate) => isWithinDomains(c.registrableDomain, PLATFORM_DOMAINS);
  const isDomainSrc = (c: Candidate) => c.provenance.some((p) => DOMAIN_SOURCES.has(p.source) || (p.source === "meta_ad_library" && !isListing(c)));
  const official = (c: Candidate) => !isDomainSrc(c) && isWithinDomains(c.registrableDomain, brand.officialDomains);
  const listings = cands.filter((c) => !isDomainSrc(c) && isListing(c));
  const web = cands.filter((c) => !listings.includes(c) && !official(c));
  const inspected = (c: Candidate) => isDomainSrc(c) || c.inspectedAt !== undefined || isWithinDomains(c.registrableDomain, KNOWN_RETAILERS);
  const domainCands = web.filter(inspected);
  shareDomainFacts(domainCands);
  for (const c of domainCands) {
    c.clusterHints = undefined;
    c.assessment = assessDomainCandidate(c, brand);
  }
  const hints = clusterHints(domainCands);
  for (const c of domainCands) {
    c.clusterHints = hints.get(c.id);
    c.assessment = assessDomainCandidate(c, brand);
  }
  for (const c of web.filter((x) => !inspected(x))) c.assessment = deferredAssessment(c, c.skipReason ?? `over the cap of ${MAX_WEB_FETCHES} page fetches in this scan`);
  for (const c of listings) {
    c.listing = listingFacts(c);
    c.assessment = assessListing(c, brand);
  }
  markDuplicateListings(listings);
  markDuplicateSocial(listings);
  for (const c of cands.filter(official)) c.assessment = { category: "official", score: 0, signals: ["official domain"], missingEvidence: [], nextStep: "none" };
  for (const c of cands) if (c.assessment) c.assessment.lane = laneOf(c);
  return cands;
}

/**
 * Order in which search-found web pages are fetched within the per-scan cap (lower first): the brand in the host or
 * search title, then found by an official photo, then never inspected, then stale; the brand's own sites last.
 */
export function inspectionRank(c: Candidate, brand: BrandProfile, ownSites: Set<string>, settled: Set<string> = new Set()): number {
  if (ownSites.has(c.registrableDomain)) return 5;
  // The brand in the host first: photo search adds hundreds of pages with the brand in their title (mostly resellers),
  // which pushed brand-named domains past the cap on 2026-12-08.
  if (matchesBrandToken(c.host, brand.domainTokens) !== null) return 0;
  // A domain an earlier scan already read as an ordinary business: its other product pages wait.
  if (settled.has(c.registrableDomain)) return 4;
  const names = [brand.name, ...brand.aliases].map((n) => n.toLowerCase());
  if (names.some((n) => (c.title ?? "").toLowerCase().includes(n))) return 1;
  if (c.provenance.some((p) => isPhotoSource(p.source))) return 2;
  return c.inspectedAt === undefined ? 3 : 4;
}

/** Categories of a domain read before that need no new page fetch ahead of unknown domains. */
const SETTLED_CATEGORIES: ThreatCategory[] = [
  "potential_legitimate_reseller",
  "secondhand_resale",
  "coupon_or_deal_site",
  "unrelated_business",
  "compatible_accessory",
];

/**
 * Fetch order for search-found pages: by inspectionRank, but one page per domain first. Ordinary product pages of a
 * shop that already has a page in the list (photo search finds dozens per retailer) go after the first page of
 * every other domain of the same or the next-lower tier, so new and brand-named domains are not crowded out.
 */
export function fetchOrder(cands: Candidate[], rank: (c: Candidate) => number): Candidate[] {
  const sorted = [...cands].sort((a, b) => rank(a) - rank(b) || b.lastSeen.localeCompare(a.lastSeen));
  const seen = new Map<string, number>();
  const key = new Map<Candidate, number>();
  for (const c of sorted) {
    const n = seen.get(c.registrableDomain) ?? 0;
    seen.set(c.registrableDomain, n + 1);
    key.set(c, rank(c) + (n > 0 ? 3 : 0));
  }
  return sorted.sort((a, b) => (key.get(a) ?? 0) - (key.get(b) ?? 0));
}

/**
 * How long a production scan waits for queued DataForSEO tasks. 4 minutes, not 7: with 7, inspection, photo checks and
 * assessment did not fit in the 720 s scan deadline (206 photo checks skipped in a Loop scan). Tasks not ready by then
 * are collected free of charge by the next scan.
 */
export const PROD_SEARCH_WAIT_MS = 4 * 60_000;

/** Scan metric for step 4b. Every check counts once in the outcomes (provider-image non-matches too), so they add up. */
export function photoCheckSummary(providerImages: number, pages: number, skipped: number, verdicts: Record<string, number>): string {
  const outcomes = Object.entries(verdicts).map(([v, n]) => `${n} ${v}`).join(", ");
  return `${providerImages + pages - skipped} checked (${providerImages} provider images first, then ${pages} pages): ${outcomes}`;
}
