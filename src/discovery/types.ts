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
});
export type BrandProfile = z.infer<typeof BrandProfileSchema>;

export type SourceId =
  | "permutation_dns"
  | "nrd_feed"
  | "crtsh"
  | "dataforseo_google_organic"
  | "dataforseo_google_shopping"
  | "dataforseo_amazon"
  | "dataforseo_search_by_image"
  | "serpapi_google"
  | "meta_ad_library"
  | "dataforseo_google_ads"
  | "manual";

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
  | "insufficient_evidence";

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
  otherBrandsHint: number;
  prices: { amount: number; currency: string }[];
  imageUrls: string[];
  /** Unusual same-site asset directories; shared ones link sites built from one shop kit. Absent on older findings. */
  assetFingerprints?: string[];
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
  via?: "urlscan";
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
  /** Last urlscan.io check of this candidate (screenshot + rendered page), if any. */
  urlscan?: { uuid: string; resultUrl: string; checkedAt: string; status?: number; error?: string };
  /** Deterministic assessment (observed facts -> rules). */
  assessment?: Assessment;
  /** Optional AI assessment, always kept separate from deterministic facts. */
  ai?: unknown;
}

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

export interface Assessment {
  category: ThreatCategory;
  score: number; // 0..100 investigation priority, NOT a probability of infringement
  signals: string[];
  missingEvidence: string[];
  nextStep: string;
}
