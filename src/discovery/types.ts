import { z } from "zod";
import type { PhotoCheck } from "./photoMatch";
import type { PageProduct, ShopFacts } from "./shopFacts";

/** Brand context supplied by the customer / operator. Never derived from untrusted pages. */
export const BrandProfileSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  /** Lowercase tokens used for domain matching, e.g. "littledutch", "little-dutch". */
  domainTokens: z.array(z.string().min(3)).min(1),
  aliases: z.array(z.string()).default([]),
  officialDomains: z.array(z.string()).min(1),
  /** Domains of known authorized sellers / retailers / own defensive registrations. */
  authorizedDomains: z.array(z.string()).default([]),
  keywords: z.array(z.string()).default([]),
  /**
   * Products; an optional price (EUR, from the customer) is the official reference for price checks. An optional
   * image is the URL of an official product photo, searched with Google image search to find copies of it.
   */
  products: z
    .array(z.object({ name: z.string(), gtin: z.string().optional(), price: z.number().positive().optional(), image: z.string().regex(/^https:\/\/\S+$/).optional() }))
    .default([]),
  countries: z.array(z.string().length(2)).default(["NL", "BE"]),
  /** Words that indicate the page is about this brand's product category (for relevance). */
  categoryTerms: z.array(z.string()).default([]),
  /**
   * Marketplace sweep: a search phrase for the product's design WITHOUT the brand name ("ring earplugs noise
   * reduction"), entered by an operator, to find unbranded copies. Optional.
   */
  marketQuery: z.string().optional(),
  /**
   * The brand's own social accounts ("instagram.com/name", "tiktok.com/@name"), read from links on its official site
   * during a scan. Not stored on the brand row; operators list extra own accounts in authorizedDomains the same way.
   */
  officialSocial: z.array(z.string()).default([]),
  /**
   * Brand-named web domains the official site links to (e.g. a professional webshop), read during a scan like
   * officialSocial. Linked by the brand itself, so treated as brand-run or brand-endorsed; not stored on the brand row.
   */
  officialLinked: z.array(z.string()).default([]),
  /**
   * Countries (ISO 3166 alpha-2, lowercase) the official site has its own localized pages for ("/pl-en/", hreflang
   * "de-at"), read during a scan. A brand-named site for a country NOT in this list is typically a regional
   * distributor; one for a listed country competes with the brand's own shop. Empty = unknown.
   */
  officialMarkets: z.array(z.string()).default([]),
});
export type BrandProfile = z.infer<typeof BrandProfileSchema>;

export type SourceId =
  | "permutation_dns"
  | "nrd_feed"
  | "crtsh"
  | "ct_log"
  | "dataforseo_google_organic"
  | "dataforseo_google_shopping"
  | "dataforseo_amazon"
  | "dataforseo_search_by_image"
  | "gcv_web_detection"
  | "serpapi_lens"
  | "reverse_ip"
  | "serpapi_google"
  | "meta_ad_library"
  | "dataforseo_google_ads"
  | "urlscan_search"
  | "market_sweep"
  | "manual";

/** Sources that search with an official product photo (reverse image search): their hits are discovery, verified later. */
export const PHOTO_SOURCES: SourceId[] = ["dataforseo_search_by_image", "gcv_web_detection", "serpapi_lens"];
export const isPhotoSource = (s: SourceId) => PHOTO_SOURCES.includes(s);

/** Retrieval state of a candidate: never conflate "not inspected" with "clean". */
export type RetrievalState = "discovered" | "retrieved" | "unavailable" | "not_inspected";

export type ThreatCategory =
  | "official"
  | "authorized_or_brand_owned"
  | "suspected_fake_webshop"
  | "suspected_impersonation"
  | "suspected_counterfeit_listing"
  | "suspected_copied_content"
  | "potential_legitimate_reseller"
  | "unrelated_business"
  | "coupon_or_deal_site"
  | "parked_or_for_sale"
  | "inactive_or_suspended"
  | "no_website"
  | "insufficient_evidence"
  /** A third-party product sold as fitting the brand's products ("for Bugaboo"): naming the brand to say what it fits. */
  | "compatible_accessory"
  /** Second-hand or refurbished resale of the brand's products. */
  | "secondhand_resale";

/** AI judgement (advisory) of a marketplace thumbnail against the brand's official product photos. */
export interface DesignCheck {
  /** Same kind of product with the same distinctive design (genuine or copy: a thumbnail cannot tell). */
  sameDesign: boolean;
  /** A crop or edit of one of the official photos. */
  samePhoto: boolean;
  /** The brand's logo or name is visible in the thumbnail. */
  brandVisible: boolean;
  confidence: number;
  /** The official photos it was compared with. */
  references: string[];
  model: string;
  checkedAt: string;
}

export interface Provenance {
  source: SourceId;
  query: string;
  at: string; // ISO timestamp
  detail?: string;
}

export interface DomainFacts {
  resolves: boolean;
  a: string[];
  mx: boolean;
  registeredAt?: string;
  registrar?: string;
  /** Registrar abuse mailbox from RDAP (role address only, never a person's address). */
  registrarAbuseEmail?: string;
  rdapStatus?: "ok" | "not_found" | "error" | "unsupported";
  /** Registry status codes from RDAP (e.g. "client hold", "server hold", "inactive"); absent on older findings. */
  eppStatus?: string[];
  ipNetwork?: string;
  ipCountry?: string;
  /** Hosting network's abuse mailbox from RDAP (role address only) and known abuse form. */
  hostAbuseEmail?: string;
  hostAbuseForm?: string;
  /** Earliest-known public archive snapshot (Wayback availability API), for historical context. */
  archivedSnapshot?: { url: string; timestamp: string };
}

export interface PageFacts {
  finalUrl: string;
  httpStatus: number;
  redirectChain: string[];
  title?: string;
  description?: string;
  lang?: string;
  bytes: number;
  contentHash: string;
  brandMentions: number;
  officialLinks: number;
  shopSignals: string[];
  discountSignals: string[];
  parkedSignals: string[];
  inactiveSignals: string[];
  /** Bot-check / challenge page text ("Verifying your connection", "Just a moment"): we saw a gate, not the site. */
  challengeSignals?: string[];
  otherBrandsHint: number;
  prices: { amount: number; currency: string }[];
  imageUrls: string[];
  /** Unusual same-site asset directories; shared ones link sites built from one shop kit. Absent on older findings. */
  assetFingerprints?: string[];
  /** Operator ids in the page code ("ga:G-…", "gtm:…", "fbpixel:…", "shopify:…", "jsonld:<domain>"). Absent on older findings. */
  siteIds?: string[];
  /** Products shown on the page (structured data or product cards). Absent on older findings. */
  products?: PageProduct[];
  /** Version of the page extractor that produced these facts (see PAGE_EXTRACTOR). */
  extractor?: number;
  /** Same-site contact/imprint/about/terms links, used to collect shop details. */
  contactLinks?: string[];
  /** Business details read from this page and its contact/imprint pages (queue candidates only). */
  shopFacts?: ShopFacts;
  error?: string;
  /** Set when these facts come from urlscan.io's rendered page because the site refused our own fetch. */
  via?: "urlscan" | "archive";
}

export interface Candidate {
  /** Stable id = sha256(normalizedUrl). */
  id: string;
  brandId: string;
  url: string;
  normalizedUrl: string;
  host: string;
  registrableDomain: string;
  title?: string;
  description?: string;
  imageUrl?: string;
  seller?: string;
  price?: number;
  currency?: string;
  externalId?: string;
  firstSeen: string;
  lastSeen: string;
  provenance: Provenance[];
  retrieval: RetrievalState;
  inspectedAt?: string;
  clusterHints?: string[];
  domain?: DomainFacts;
  page?: PageFacts;
  /** What a Meta Ad Library ad showed when last seen (only on ad findings). Observed facts, no assessment. */
  ad?: AdFacts;
  /** Google Ads Transparency Center: the advertiser account (advertiser findings) or the ads run for this domain. Observed facts. */
  googleAds?: GoogleAdsFacts;
  /** For pages found by Google image search: whether the page really shows the official photo. */
  photoCheck?: PhotoCheck;
  /** Marketplace sweep: AI comparison of the listing thumbnail with official product photos. Advisory, never proof. */
  designCheck?: DesignCheck;
  /**
   * Marketplace sweep: the last design check that could not be done (AI error, unreadable image). Not a verdict: the
   * listing is not judged and is tried again by the next sweep.
   */
  designCheckError?: { reason: string; at: string };
  /** Last urlscan.io check of this candidate (screenshot + rendered page), if any. */
  urlscan?: { uuid: string; resultUrl: string; checkedAt: string; status?: number; error?: string };
  /**
   * The last page we actually read with brand or shop content, kept when a later fetch fails or is blocked, so an
   * empty response never erases earlier evidence. seenAt = when it was read.
   */
  lastGoodPage?: PageFacts & { seenAt: string };
  /**
   * Public urlscan.io scans of this host (other people's scans, found by urlscan search): what the site showed then.
   * Third-party observations with their date; newest first, at most 3.
   */
  urlscanSeen?: UrlscanSighting[];
  /** Current reachability, separate from any threat assessment (see Availability). */
  availability?: Availability;
  /** Why this candidate was not (fully) processed in the last scan: fetch cap, budget stop, ... Absent when it was. */
  skipReason?: string;
  /** Marketplace listing facts from search data (platform product id, wholesale wording). Observed facts only. */
  listing?: ListingFacts;
  /** Deterministic assessment (observed facts -> rules). */
  assessment?: Assessment;
  /** Optional AI assessment, always kept separate from deterministic facts. */
  ai?: unknown;
}

export interface UrlscanSighting {
  /** When urlscan.io scanned it (ISO). */
  at: string;
  url: string;
  title?: string;
  status?: number;
  ip?: string;
  asn?: string;
  /** Domain age urlscan reported at scan time. */
  domainAgeDays?: number;
  /** Public result page and screenshot. */
  resultUrl: string;
  screenshot?: string;
}

/**
 * Reachability of a site at the last check. Not a verdict: an unreachable site is neither safe nor proven fraudulent.
 * online: we read a page. blocked: 401/403/429 or refused. bot_check: a challenge page instead of the site.
 * no_dns: the name does not resolve (removed, held or never set up). no_site: the host answers but has no site for
 * this name (TLS refused, platform "store unavailable"). removed: 404/410. parked: a parking or for-sale page.
 * error: timeout or 5xx. unknown: not checked.
 */
export type Availability = "online" | "blocked" | "bot_check" | "no_dns" | "no_site" | "removed" | "parked" | "error" | "unknown";

export interface GoogleAdsFacts {
  advertisers: { id: string; name: string; verified?: boolean; approxAds?: number; location?: string }[];
  /** Up to 10 ads (format, preview image URL, Transparency Center link, first/last shown). */
  creatives: { advertiserId: string; creativeId: string; url?: string; format?: string; previewImage?: string; firstShown?: string; lastShown?: string }[];
  checkedAt: string;
}

export interface AdFacts {
  advertiser: string;
  pageId?: string;
  startedAt?: string;
  platforms: string[];
  /** Ad texts and link titles as shown in the Ad Library (untrusted text, displayed escaped). */
  bodies: string[];
  linkTitles: string[];
  /** Registrable domains the ad links to (from its link caption). */
  linkDomains: string[];
  lastSeen: string;
}

export interface ListingFacts {
  platform: string;
  /** The platform's own product / item id, when the URL carries one. */
  productId?: string;
  /** Another URL of the same listing (language subdomain, mobile site) that this candidate duplicates. */
  duplicateOf?: string;
  /** Wholesale / bulk / private-label wording in the title or snippet ("MOQ", "wholesale", "OEM"). */
  wholesaleSignals?: string[];
  /** The listing's own product image URL as the search engine reported it (marketplace CDN). */
  sourceImage?: string;
  /** The search engine's thumbnail of that image (what the AI design check compared). */
  seenThumb?: string;
}

/**
 * Which list a finding belongs on. active: a live page we fetched that looks like a threat. unverified: we could not
 * see enough (blocked, bot check, offline fetch, search data only). historical: dormant now (no website, parked, held,
 * suspended): intelligence, not proof of past fraud or of removal. dismissed: official, authorized, unrelated, reseller.
 */
export type Lane = "active" | "unverified" | "historical" | "dismissed";

/**
 * The separate questions behind an assessment (see evidence.ts). The assessment's score is the investigation urgency;
 * these say why, and keep brand use, fraud indicators, business legitimacy and the brand's authorization apart.
 */
export interface AssessmentDimensions {
  /** 0..100: how much the site or listing is about this brand. */
  brandRelevance: number;
  /** 0..100: observed fraud indicators only. Brand use, shop markers and shared tracking ids are not fraud evidence. */
  fraudEvidence: number;
  /** 0..100: signs of an established, identifiable business. Not authorization. */
  legitimacy: number;
  /** Only what the brand says: its own domain, its authorized list, linked from its site; else unknown. */
  authorization: "official" | "authorized_list" | "linked_by_brand" | "unknown";
  /** Marketplace listings: what kind of offer it looks like (observed wording and facts, not a verdict). */
  listingKind?: ListingKind;
  fraudSignals: string[];
  legitimacySignals: string[];
}

export type ListingKind = "compatible_accessory" | "secondhand_resale" | "counterfeit_branded" | "design_or_photo_copy" | "branded_offer" | "generic";

export interface Assessment {
  category: ThreatCategory;
  score: number; // 0..100 investigation priority (urgency), NOT a probability of infringement
  /** Why, per dimension (absent on findings assessed before 2026-12-10). */
  dimensions?: AssessmentDimensions;
  signals: string[];
  missingEvidence: string[];
  nextStep: string;
  /** Set by the pipeline after assessment (absent on older findings). */
  lane?: Lane;
}
