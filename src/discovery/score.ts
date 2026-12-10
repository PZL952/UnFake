import { domainEvidence, FRAUD_MIN, LEGIT_MIN } from "./evidence";
import { hostOf, isWithinDomains, registrableDomain } from "./normalize";
import { matchesBrandToken } from "./permutations";
import { FAR_BELOW_PCT, farBelowMarket, pctBelowReference } from "./priceCheck";
import { foldText, isAmbiguousName, namesBrand, namesBrandOrCore, productTerms } from "./relevance";
import { KNOWN_RETAILERS } from "./retailers";
import { type Assessment, type AssessmentDimensions, type Availability, type BrandProfile, type Candidate, isPhotoSource, type Lane, type ListingFacts, type ListingKind, type ThreatCategory } from "./types";

const DAY = 86_400_000;

/** Words in a page title that mark a discount-code / voucher site (they list codes, they don't sell the product). */
export const COUPON_TITLE = /kortingscode|actiecode|promo ?codes?|promotiecode|couponcode|coupon|voucher|cashback|waardebon|gutschein|rabattcode|code promo|codes? de réduction|discount codes?/i;

/**
 * Deterministic assessment from observed facts only. The score is an investigation priority,
 * not a probability of infringement. Nothing here establishes fraud or legal infringement.
 */
export const MARKETPLACE_DOMAINS = [
  "amazon.nl", "amazon.de", "amazon.com.be", "amazon.fr", "amazon.com", "amazon.co.uk", "bol.com", "ebay.com", "ebay.nl", "ebay.de",
  "marktplaats.nl", "2dehands.be", "aliexpress.com", "temu.com", "alibaba.com", "etsy.com", "vinted.nl", "vinted.be", "kaufland.de",
  "cdiscount.com", "allegro.pl", "shein.com", "fruugo.nl", "wish.com", "dhgate.com", "joom.com", "made-in-china.com", "lightinthebox.com",
  // Marketplace country sites seen in benchmark scans (brand/catalog pages of second-hand and general marketplaces).
  "vinted.de", "vinted.fr", "vinted.it", "vinted.es", "vinted.pl", "vinted.pt", "vinted.lt", "vinted.cz", "vinted.at", "vinted.ie", "vinted.se",
  "vinted.dk", "vinted.fi", "vinted.co.uk", "vinted.com", "ebay.fr", "ebay.it", "ebay.es", "ebay.co.uk", "ebay.be", "lazada.com.ph", "lazada.co.th",
  "shein.nl", "temu.nl",
];
/** Cross-border marketplaces where EU brands rarely sell themselves; a branded listing there deserves review. */
export const HIGH_RISK_MARKETPLACES = ["aliexpress.com", "alibaba.com", "temu.com", "dhgate.com", "wish.com", "joom.com", "made-in-china.com", "lightinthebox.com"];
/** Platforms we never fetch (login walls / search wrappers); assessed from search data only. */
export const PLATFORM_DOMAINS = [...MARKETPLACE_DOMAINS, "google.nl", "google.be", "google.com", "facebook.com", "instagram.com", "tiktok.com", "pinterest.com", "youtube.com"];

/** Replica wording. "1:1" only on its own: "1:12" is the usual dollhouse/model scale, not a copy claim. */
export const REPLICA_WORDS = /replica|\bcopy\b|kopie|namaak|inspired by|\bdupe\b|(?<![\d:])1:1(?![\d:])/;

/**
 * Search, category or tag pages of a marketplace (e.g. AliExpress /w/wholesale-little-dutch.html): platforms
 * generate them for any search term, so they show what the platform matched, not that anyone sells the brand.
 */
export function isPlatformSearchPage(url: string): boolean {
  try {
    const u = new URL(url);
    const p = u.pathname.toLowerCase();
    if (/\/w\/wholesale-|\/wholesale\/|\/popular\/|\/showroom\/|\/countrysearch\/|\/sch\/|\/search|\/zoeken|\/catalog|\/market\/|\/q\/|\/b\/|\/hot-products?\/|^\/discover\/|^\/clp\/|^\/live\//.test(p)) return true;
    // Amazon best-seller lists and brand stores; TikTok Shop keyword pages.
    if (/(^|\.)amazon\.[a-z.]+$/.test(u.hostname) && /\/(gp\/bestsellers|zgbs|best-sellers-|stores)\//.test(p)) return true;
    if (u.hostname === "shop.tiktok.com" && /^\/[a-z]{2}\/k\//.test(p)) return true;
    // bol.com category lists ("/nl/nl/l/speelgoedauto-s-voor-4-jaar/10627/…").
    if (/(^|\.)bol\.com$/.test(u.hostname) && /^\/(nl|be)\/(nl|fr)\/l\//.test(p)) return true;
    if (/(^|\/)s\/?$/.test(p) && (u.searchParams.has("k") || u.searchParams.has("searchtext") || u.searchParams.has("q"))) return true;
    return u.searchParams.has("search_text") || u.searchParams.has("searchtext");
  } catch {
    return false;
  }
}

/** URL paths of a single listing on the cross-border marketplaces we know well; anything else there is a blog, guide or search page. */
const LISTING_PATHS: [string, RegExp][] = [
  ["aliexpress.com", /^\/(item|i)\/\d/],
  ["alibaba.com", /^\/(product-detail\/|product\/\d)/],
  ["dhgate.com", /^\/(product|goods)\//],
  ["wish.com", /^\/([a-z]{2}\/)?product\//],
];

/** Platform product id patterns: [platform, path regex with the id as group 1]. */
const PRODUCT_ID: [string, RegExp][] = [
  ["alibaba.com", /^\/product-detail\/.*?[_-](\d{9,})\.html/i],
  ["alibaba.com", /^\/product\/(\d{9,})\//i],
  ["aliexpress.com", /^\/(?:item|i)\/(\d{6,})/i],
  ["dhgate.com", /^\/(?:product|goods)\/.*?\/(\d{6,})\.html/i],
  ["temu.com", /-g-(\d{6,})\.html/i],
  ["amazon", /\/(?:dp|gp\/product)\/([A-Z0-9]{10})/],
  ["ebay", /^\/itm\/(?:[^/]+\/)?(\d{9,})/i],
  ["bol.com", /\/p\/[^/]+\/(\d{9,})/i],
  ["marktplaats.nl", /\/(m\d{6,})/i],
  ["2dehands.be", /\/(m\d{6,})/i],
  ["vinted", /^\/items\/(\d{6,})/i],
  ["etsy.com", /^\/(?:[a-z]{2}\/)?listing\/(\d{6,})/i],
  ["wish.com", /\/product\/([a-f0-9]{16,})/i],
  ["shein.com", /-p-(\d{6,})(?:-cat-\d+)?\.html/i],
  ["tiktok.com", /\/(?:view\/product|shop\/pdp\/[^/]+)\/(\d{10,})/i],
];

/**
 * "platform:id" for a single marketplace listing, the same for every language subdomain or mobile URL of it
 * (nl.aliexpress.com, dutch.alibaba.com, m.alibaba.com, ie.dhgate.com, ...). Undefined when the URL carries no id.
 */
export function listingKey(url: string): string | undefined {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return undefined;
  }
  const reg = registrableDomain(u.hostname) ?? "";
  for (const [platform, re] of PRODUCT_ID) {
    const match = platform.includes(".") ? isWithinDomains(reg, [platform]) : reg.split(".")[0] === platform;
    if (!match) continue;
    const id = u.pathname.match(re)?.[1];
    if (id) return `${platform.split(".")[0]}:${id.toLowerCase()}`;
  }
  return undefined;
}

/** Wholesale, bulk and private-label wording: observed facts about how a listing is offered, not a verdict. */
const WHOLESALE = [/\bwholesale\b/i, /groothandel/i, /gro(ß|ss)handel/i, /\bmoq\b/i, /\boem\b/i, /\bodm\b/i, /customi[sz]able|custom logo|maatwerk/i, /ready to ship/i, /low price/i, /factory (price|direct)/i];

export const wholesaleSignals = (text: string) => [...new Set(WHOLESALE.map((p) => p.exec(text)?.[0]?.toLowerCase()).filter((x): x is string => Boolean(x)))];

/** Listing facts read from the URL and search data (platform, product id, wholesale wording). */
export function listingFacts(c: Candidate): ListingFacts {
  const w = wholesaleSignals(`${c.title ?? ""} ${c.description ?? ""}`);
  return { platform: c.registrableDomain, productId: listingKey(c.url)?.split(":")[1], wholesaleSignals: w.length ? w : undefined, sourceImage: c.listing?.sourceImage, seenThumb: c.listing?.seenThumb };
}

/**
 * The same listing found under several URLs counts once: the copy with the highest score (then the shortest URL)
 * keeps its assessment; the others get score 0 and say which URL they duplicate. Never drops a candidate.
 */
export function markDuplicateListings(listings: Candidate[]): number {
  const groups = new Map<string, Candidate[]>();
  for (const c of listings) {
    const key = listingKey(c.url);
    if (!key) continue;
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }
  let dupes = 0;
  for (const [key, group] of groups) {
    if (group.length < 2) continue;
    const [primary, ...rest] = [...group].sort((a, b) => (b.assessment?.score ?? 0) - (a.assessment?.score ?? 0) || a.url.length - b.url.length);
    for (const c of rest) {
      dupes++;
      c.listing = { ...(c.listing ?? { platform: c.registrableDomain }), duplicateOf: primary?.url };
      c.assessment = {
        ...(c.assessment ?? mk("insufficient_evidence", 0, [], [], "")),
        score: 0,
        signals: [...(c.assessment?.signals ?? []), `same listing as ${primary?.url} (${key}): counted once`],
        nextStep: "None: review the other URL of this listing.",
      };
    }
  }
  return dupes;
}

/**
 * Many posts of one social account count as one entity: the highest-scoring post keeps its assessment, the others
 * get score 0 and point to it (they stay stored as evidence). Accounts are never merged with each other.
 */
export function markDuplicateSocial(cands: Candidate[]): number {
  const groups = new Map<string, Candidate[]>();
  for (const c of cands) {
    if (!isWithinDomains(c.registrableDomain, SOCIAL_DOMAINS) || c.listing?.duplicateOf) continue;
    const h = socialHandle(c.url, c.title);
    if (!h) continue;
    const key = `${c.registrableDomain.split(".")[0]}:${h}`;
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }
  let dupes = 0;
  for (const [key, group] of groups) {
    if (group.length < 2) continue;
    const [primary, ...rest] = [...group].sort((a, b) => (b.assessment?.score ?? 0) - (a.assessment?.score ?? 0) || a.url.length - b.url.length);
    for (const c of rest) {
      dupes++;
      c.listing = { ...(c.listing ?? { platform: c.registrableDomain }), duplicateOf: primary?.url };
      c.assessment = {
        ...(c.assessment ?? mk("insufficient_evidence", 0, [], [], "")),
        score: 0,
        signals: [...(c.assessment?.signals ?? []), `same account as ${primary?.url} (${key}): counted once`],
        nextStep: "None: review the account's main result.",
      };
    }
  }
  return dupes;
}

/**
 * A page on AliExpress, Alibaba, DHgate or Wish that is not a single listing: blogs (tech.dhgate.com, /blog/), buying guides,
 * "/g/" keyword pages and "/pla/" ad blocks. Those platforms write them for any search term, so they say nothing about a seller.
 */
export function isMarketplaceNonListing(url: string, registrableDomain: string): boolean {
  const rule = LISTING_PATHS.find(([d]) => isWithinDomains(registrableDomain, [d]));
  if (!rule) return false;
  try {
    return !rule[1].test(new URL(url).pathname.toLowerCase());
  } catch {
    return false;
  }
}

/** The words of a URL's path, for a page whose title is unknown ("/Little-Dutch-2498-Kitchen/dp/B0…" → "little dutch 2498 kitchen dp b0…"). */
export function urlWords(url: string): string {
  try {
    return decodeURIComponent(new URL(url).pathname).replace(/[-_/+.]+/g, " ").trim();
  } catch {
    return "";
  }
}

/** The brand has product-category words and none of them occurs in the text (the brand name itself does not count). */
export function offTopic(text: string, brand: BrandProfile): boolean {
  if (!brand.categoryTerms.length) return false;
  // The brand name itself is no evidence, even when it contains a product word ("Fixture Toys Landscaping").
  return productTerms(text, brand).length === 0;
}
const OFF_TOPIC_SIGNAL = "none of the brand's product words in title or snippet (probably another product or meaning of the name)";

/** Text without decorations: "L͎i͎t͎t͎l͎e͎" and mathematical bold letters become plain "Little". */
export const plainText = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "");
export { foldText };

/** Social platforms: public posts/profiles found by search, assessed from search data only (never fetched). */
export const SOCIAL_DOMAINS = ["instagram.com", "facebook.com", "tiktok.com"];

/** Whether a candidate was found by searching one of the brand's official product photos (discovery only, not evidence). */
const PHOTO_SOURCE_LABEL: Record<string, string> = {
  dataforseo_search_by_image: "Google image search",
  gcv_web_detection: "Google Cloud Vision web detection",
  serpapi_lens: "Google Lens exact matches",
};

export const foundByPhoto = (c: Candidate) => c.provenance.some((p) => isPhotoSource(p.source));
/**
 * Whether the candidate's page was verified to show one of the brand's official photos (identical file, resized or
 * recompressed, mirrored or cropped; see photoMatch.ts). Google's visual similarity alone never counts.
 */
export const photoVerified = (c: Candidate) => foundByPhoto(c) && c.photoCheck?.matched === true;
const VIA: Record<string, string> = { file: "identical file", full: "same picture, resized or recompressed", mirrored: "same picture, mirrored", crop: "same picture, cropped or with borders" };
/** Signal for a verified photo copy. */
const photoSignal = (c: Candidate) => `shows one of the brand's official product photos (verified: ${VIA[c.photoCheck?.via ?? ""] ?? "image comparison"})`;
/** Signal for a candidate found by image search whose page was not shown to carry the official photo. Adds no points. */
const photoUnverifiedSignal = (c: Candidate) =>
  c.photoCheck?.verdict === "no_copy"
    ? `found via Google image search, but none of its ${c.photoCheck.compared} readable images is the official photo (similar picture only; no points)`
    : "found via Google image search; its images could not be checked (similar picture only until verified; no points)";

/** Path segments that are platform pages, not account names. */
const NOT_A_HANDLE = new Set([
  "p", "reel", "reels", "explore", "stories", "tv", "tags", "groups", "marketplace", "events", "watch", "people", "pages", "share",
  "photo.php", "photo", "photos", "story.php", "permalink.php", "profile.php", "hashtag", "ads", "video", "videos", "discover", "tag", "music", "posts",
]);

/** The account name of a social result: from the URL path, else "@handle" in the title. Lowercase, without "@". */
export function socialHandle(url: string, title?: string): string | undefined {
  try {
    const segs = new URL(url).pathname.split("/").filter(Boolean);
    const first = segs[0]?.toLowerCase();
    // Facebook pages without a username: /p/<Page-Name>-<id>/ (the name may be written in decorated characters).
    if (first === "p" && segs[1]) {
      const name = plainText(decodeURIComponent(segs[1])).toLowerCase().match(/^([a-z0-9][a-z0-9.-]{1,60})-\d{6,}$/)?.[1];
      if (name) return name;
    }
    if (first && !NOT_A_HANDLE.has(first.replace(/^@/, "")) && /^@?[a-z0-9._-]{2,50}$/.test(first)) return first.replace(/^@/, "");
  } catch {
    // unparsable URL: fall back to the title
  }
  return title?.match(/@([a-z0-9._]{2,30})/i)?.[1]?.toLowerCase();
}

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * Words that brands themselves put next to their name in account names ("airup.official", "brand_nl", "brandhq").
 * Impersonators copy the pattern too, so such a name is "authorization unknown", not proof either way.
 */
const NEUTRAL_HANDLE = /^(?:official|officiel|officieel|offiziell|oficial|ufficiale|hq|global|team|world|group|app|eu|nl|be|de|fr|uk|us|usa|at|ch|es|it|pl|se|dk|no|fi|nederland|netherlands|belgie|belgium|belgique|deutschland|germany|france|benelux|europe|international)+$/;

/** Follower or like count from a social search snippet ("1,2 mln vind-ik-leuks", "35K followers"). */
export function audienceSize(text: string): number | undefined {
  const m = text.toLowerCase().match(/(\d+(?:[.,]\d+)?)\s*(k|m|mln|mio|million|millions|miljoen|duizend|d)?\.?\s*(?:followers|volgers|abonnenten|abonnés|likes|vind-ik-leuks?|j[’']aime|mentions j[’']aime|gefällt)/);
  if (!m) return undefined;
  const n = Number((m[1] as string).replace(",", "."));
  const mult = /^(k|duizend|d)$/.test(m[2] ?? "") ? 1e3 : /^(m|mln|mio|million|millions|miljoen)$/.test(m[2] ?? "") ? 1e6 : 1;
  // "1.234 followers" (thousands separator) vs "1.2K": without a unit a dot/comma with three digits is a separator.
  const plain = !m[2] && /[.,]\d{3}$/.test(m[1] as string) ? Number((m[1] as string).replace(/[.,]/g, "")) : n * mult;
  return Number.isFinite(plain) ? Math.round(plain) : undefined;
}
const SALE_WORDS = /-\s?\d{2}\s?%|\d{2}\s?% (korting|off)|uitverkoop|opheffingsuitverkoop|\bsale\b|\boutlet\b|gratis verzending|free shipping|clearance|goedkoop|\bkorting\b/;

/** The brand's own social account names on one platform: linked from its official site, or listed by the operator. */
export function officialHandles(brand: BrandProfile, platform: string): string[] {
  const out = new Set<string>();
  for (const entry of [...brand.officialSocial, ...brand.authorizedDomains]) {
    const m = entry.toLowerCase().match(/^(?:https?:\/\/)?(?:www\.|m\.)?([a-z]+)\.com\/@?([a-z0-9._-]{2,50})\/?$/);
    if (m && m[1] === platform) out.add(m[2] as string);
  }
  return [...out];
}

/** A public Instagram, Facebook or TikTok result (profile or post) that names the brand. */
export function assessSocial(c: Candidate, brand: BrandProfile): Assessment {
  const platform = c.registrableDomain.split(".")[0] ?? c.registrableDomain;
  const handle = socialHandle(c.url, c.title);
  const signals = [`public ${platform} result${handle ? ` from @${handle}` : ""}`];
  const names = [brand.name, ...brand.aliases];
  const tokens = [...brand.domainTokens, ...names].map(squash).filter((t) => t.length >= 3);
  const h = handle ? squash(handle) : "";
  if (h && tokens.includes(h))
    return mk("authorized_or_brand_owned", 2, [...signals, "account name equals the brand name: most likely the brand's own account"], ["confirmation that this is the brand's account"], "None, unless the brand says this is not their account.");
  // Accounts the brand links from its own site, or that the operator listed as its own (authorized "instagram.com/name").
  if (h && officialHandles(brand, platform).map(squash).includes(h))
    return mk("authorized_or_brand_owned", 0, [...signals, `@${handle} is linked from the brand's official site or listed as its own account`], [], "None.");
  const raw = `${c.title ?? ""} ${c.description ?? ""}`;
  const text = plainText(raw).toLowerCase();
  let score = 15;
  let category: ThreatCategory = "insufficient_evidence";
  // A shop word in a look-alike account name, a link to a shop or replica wording: never capped for missing product words.
  let strong = false;
  let neutralName = false;
  if (namesBrand(raw, brand)) {
    score += 5;
    signals.push("brand name in the post or profile");
  }
  if ((raw.match(/[a-z][\u0300-\u036f]/gi)?.length ?? 0) >= 3 || /[\u{1D400}-\u{1D7FF}]/u.test(raw)) {
    score += 10;
    signals.push("name written in decorated characters (a way to slip past name filters)");
  }
  if (h && tokens.some((t) => h.includes(t))) {
    const rest = h.replace(tokens.find((t) => h.includes(t)) ?? "", "");
    if (NEUTRAL_HANDLE.test(rest)) {
      neutralName = true;
      score += 10;
      signals.push(`account name @${handle} is the brand plus "${rest}": brands use this pattern for their own accounts and impersonators copy it; authorization unknown`);
    } else {
      score += 25;
      category = "suspected_impersonation";
      signals.push(`account name @${handle} contains the brand name but is not the brand's own name`);
      if (/outlet|sale|shop|store|korting|deals|discount|kopen|cheap|goedkoop/.test(rest)) {
        score += 10;
        strong = true;
        signals.push("account name adds a shop/sale word to the brand");
      }
    }
  }
  // Sale wording alone is common in retailer, influencer and sample-sale posts: it adds a little, not enough for review.
  if (SALE_WORDS.test(text)) {
    score += 5;
    signals.push("sale/discount wording");
  }
  if (REPLICA_WORDS.test(text)) {
    score += 30;
    category = "suspected_counterfeit_listing";
    signals.push("replica/copy wording");
    strong = true;
  }
  const linked = linkedDomains(text).filter((d) => !isWithinDomains(d, [...brand.officialDomains, ...brand.authorizedDomains, ...brand.officialLinked, ...PLATFORM_DOMAINS, ...KNOWN_RETAILERS]));
  const replica = REPLICA_WORDS.test(text);
  if (linked.length) {
    score += 15;
    signals.push(`sends people to ${linked.join(", ")}`);
  }
  const photo = photoVerified(c);
  const named = namesBrand(raw, brand);
  if (photo) {
    score += named && !strong ? 5 : 15;
    signals.push(photoSignal(c));
  } else if (foundByPhoto(c)) signals.push(photoUnverifiedSignal(c));
  const audience = audienceSize(raw);
  if (audience !== undefined && audience >= 20_000) signals.push(`about ${audience.toLocaleString("en")} followers or likes (an established account; followers can be bought, so this only lowers priority)`);
  let cap = 70;
  // An account named like the brand's own ("brand.official", "brand_nl") without shop wording, replica wording or a link
  // to a shop, or a large established account without those: not worth a review on the name alone.
  if (!strong && !linked.length && !photo && (neutralName || (audience ?? 0) >= 20_000)) {
    cap = neutralName ? 25 : 20;
    signals.push("no shop, replica or link evidence in the post: kept out of the review queue (authorization unknown, not cleared)");
  }
  // Everyday-word names ("Reeds Rains Sale"): without product words even a shop word in the account name says nothing.
  const ambiguousOffTopic = isAmbiguousName(brand) && (offTopic(text, brand) || !named) && !replica;
  if (!photo && !linked.length && ((!strong && offTopic(text, brand)) || ambiguousOffTopic)) {
    cap = 20;
    category = "insufficient_evidence";
    signals.push(OFF_TOPIC_SIGNAL);
  } else if (!photo && !linked.length && category === "insufficient_evidence" && COUPON_TITLE.test(text)) {
    cap = 15;
    signals.push("discount-code post (influencer or affiliate)");
  }
  return mk(
    category,
    Math.min(score, cap),
    signals,
    ["the account behind the post (who runs it, since when)", "screenshot of the post or profile", "whether the brand works with this account"],
    "Operator: open the post or profile in a normal browser, take a screenshot and check who runs the account.",
  );
}

/** Web domains written in a text, e.g. "shop now at fixture-shop.example" (lowercase, registrable). */
export function linkedDomains(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.toLowerCase().matchAll(/(?<![@\w.-])((?:[a-z0-9-]+\.)+(?:com|nl|be|de|fr|shop|store|net|org|eu|online|site|top|xyz|co))\b/g)) {
    const d = registrableDomain(m[1] as string);
    if (d) out.add(d);
  }
  return [...out].slice(0, 5);
}

/** Marketplace listing found by search: no page fetch (platform pages are not scraped); SERP data only. */
/** An ad found in the Meta Ad Library (the candidate URL is the public Ad Library page of the ad). */
export function assessMetaAd(c: Candidate, brand: BrandProfile): Assessment {
  const names = [brand.name, ...brand.aliases].map((n) => n.toLowerCase().trim());
  const advertiser = (c.seller ?? "").toLowerCase().trim();
  const signals = [`active ad in the Meta Ad Library${c.seller ? ` by page "${c.seller}"` : ""}`];
  if (advertiser && names.includes(advertiser)) return mk("official", 0, [...signals, "advertiser is the brand's own page"], [], "none");
  const text = `${c.title ?? ""} ${c.description ?? ""}`.toLowerCase();
  const links = (c.provenance.find((p) => p.source === "meta_ad_library")?.detail ?? "").match(/links to: (.*)$/)?.[1]?.split(", ").filter(Boolean) ?? [];
  const isOwn = (d: string) => isWithinDomains(d, [...brand.officialDomains, ...brand.authorizedDomains]);
  if (links.length && links.every(isOwn)) return mk("potential_legitimate_reseller", 5, [...signals, `links to the brand's own or an authorized site (${links.join(", ")})`], [], "None.");
  let score = 15;
  let category: ThreatCategory = "insufficient_evidence";
  if (names.some((n) => text.includes(n))) {
    score += 10;
    signals.push("brand name in the ad text");
  }
  const foreign = links.filter((d) => !isOwn(d) && !isWithinDomains(d, KNOWN_RETAILERS));
  if (foreign.length) {
    score += 15;
    signals.push(`ad sends people to ${foreign.join(", ")} (not an official, authorized or known retailer domain)`);
  }
  if (advertiser && names.some((n) => advertiser.includes(n) || n.includes(advertiser))) {
    score += 15;
    category = "suspected_impersonation";
    signals.push("advertiser page name resembles the brand but is not the brand's page");
  }
  if (/-\s?\d{2}\s?%|\d{2}\s?% (korting|off)|uitverkoop|opheffingsuitverkoop|\bsale\b|gratis verzending|free shipping|clearance/.test(text)) {
    score += 10;
    signals.push("discount wording in the ad");
  }
  // Without a lookalike advertiser or discount wording the ad gives no sign of selling the brand's goods (e.g. agencies,
  // SaaS tools or events naming the brand as a client): keep it below the review threshold. Linked shops are still inspected.
  if (category !== "suspected_impersonation" && !signals.includes("discount wording in the ad") && score >= 30) {
    score = 25;
    signals.push("no lookalike advertiser and no discount wording: not queued for review");
  }
  return mk(
    category,
    Math.min(score, 70),
    signals,
    ["whether the advertiser is an authorized seller", "the landing page behind the ad", "ad images vs official photos"],
    "Operator: open the ad in the Ad Library, check the advertiser and inspect the linked shop.",
  );
}

const LEGAL_FORM = /\b(b\.?v|n\.?v|bvba|sprl|srl|s\.?a|ltd|limited|inc|llc|gmbh|corp|co)\b\.?/g;
const plainName = (s: string) => s.toLowerCase().replace(LEGAL_FORM, " ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Whether an advertiser name contains the brand name (legal forms and punctuation ignored). */
export const advertiserNamesBrand = (name: string, brand: BrandProfile) => [brand.name, ...brand.aliases].map(plainName).some((n) => n && plainName(name).includes(n));

/**
 * Words that a company adds to its brand in its legal or advertiser name ("Bugaboo International BV", "Little Dutch
 * Trading B.V."). They say nothing about selling: an account named brand + only these words is most likely the brand's own.
 */
const CORPORATE_WORDS = new Set([
  "international", "trading", "group", "holding", "holdings", "europe", "global", "worldwide", "nederland", "netherlands",
  "benelux", "belgium", "belgie", "deutschland", "germany", "france", "uk", "usa", "us", "company", "brands", "retail",
  "distribution", "services", "industries", "enterprises", "ventures", "labs", "the",
]);
/** Words that turn a brand name into a shop or sale name ("Brand Outlet", "Brand Official Store"). */
const SELLING_WORDS = /\b(shop|store|outlet|sale|sales|deals?|discount|korting|uitverkoop|official|officieel|webshop|online|boutique|fashion|kids|baby|factory|warehouse|clearance)\b/;

/** The words of a name left after removing the brand name, legal forms and punctuation. */
export function extraNameWords(name: string, brand: BrandProfile): string[] | undefined {
  const plain = plainName(name);
  const n = [brand.name, ...brand.aliases].map(plainName).filter(Boolean).find((x) => plain.includes(x));
  if (!n) return undefined;
  return plain.replace(n, " ").split(/\s+/).filter(Boolean);
}

/** A Google Ads advertiser account named like the brand (the candidate URL is its Ads Transparency Center page). */
export function assessGoogleAdvertiser(c: Candidate, brand: BrandProfile): Assessment {
  const adv = c.googleAds?.advertisers[0];
  const shown = c.googleAds?.creatives.length ?? 0;
  const raw = adv?.name ?? c.seller ?? "";
  const signals = [
    `Google Ads advertiser "${adv?.name ?? c.seller ?? "?"}"${adv?.verified ? " (identity verified by Google)" : adv?.verified === false ? " (not verified by Google)" : ""}`,
    `${adv?.approxAds ?? shown} ads in the Ads Transparency Center`,
  ];
  const extra = extraNameWords(raw, brand);
  if (!extra) return mk("unrelated_business", 0, [...signals, "name does not contain the brand name"], [], "none");
  if (extra.length === 0)
    return mk("insufficient_evidence", 10, [...signals, "name equals the brand name: probably the brand's own account"], ["whether this account belongs to the brand"], "Operator: confirm it is the brand's account, then dismiss.");
  const rest = extra.join(" ");
  // Brand + company words only ("Brand International BV"). Verified by Google = an identity check on a registered
  // company of that name: treat as the brand's own company, not as a look-alike.
  if (extra.every((w) => CORPORATE_WORDS.has(w))) {
    return adv?.verified
      ? mk("authorized_or_brand_owned", 5, [...signals, `brand name plus company words only ("${rest}"), identity verified by Google: most likely the brand's own company`], ["confirmation that this company is the brand owner"], "None, unless the brand says this is not their company.")
      : mk("insufficient_evidence", 15, [...signals, `brand name plus company words only ("${rest}"): probably the brand's company, identity not verified`], ["whether this company belongs to the brand"], "Operator: check the company name with the brand.");
  }
  // Other extra words: a shop/sale word or one of the brand's product words makes it look like a seller of the brand.
  const selling = SELLING_WORDS.test(rest) || productTerms(rest, brand).length > 0;
  if (!selling)
    return mk(
      "insufficient_evidence",
      20,
      [...signals, `advertiser name adds "${rest}" to the brand name: no shop, sale or product word (often another business with the same word)`],
      ["what the advertiser sells", "where its ads link to"],
      "Optional: open the advertiser in the Ads Transparency Center.",
    );
  let score = 35;
  signals.push(`advertiser name adds "${rest}" (shop, sale or product word) to the brand name`);
  if (adv?.verified === false) {
    score += 10;
    signals.push("identity not verified by Google");
  }
  if (shown) {
    score += 5;
    signals.push(`${shown} ads visible`);
  }
  return mk("suspected_impersonation", score, signals, ["whether the advertiser is an authorized reseller", "where the ads link to", "ad images vs official photos"], "Operator: open the advertiser in the Ads Transparency Center and check its ads and landing pages.");
}

/** Second-hand marketplaces: a branded listing there is normally someone reselling what they own. */
export const SECONDHAND_MARKETS = ["vinted.nl", "vinted.be", "vinted.de", "vinted.fr", "vinted.it", "vinted.es", "vinted.pl", "vinted.pt", "vinted.lt", "vinted.cz", "vinted.at", "vinted.ie", "vinted.se", "vinted.dk", "vinted.fi", "vinted.co.uk", "vinted.com", "marktplaats.nl", "2dehands.be"];

const escapeRe = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A listing that names the brand only to say what its own product fits ("raincover for Bugaboo Fox", "geschikt voor …"). */
export function compatibleWith(text: string, brand: BrandProfile): boolean {
  const names = [brand.name, ...brand.aliases].filter((n) => n.trim().length >= 3).map(escapeRe);
  if (!names.length) return false;
  const re = new RegExp(
    `\\b(?:for|fits?|compatible with|suitable for|designed for|geschikt voor|passend voor|passend f(?:ü|ue)r|passt (?:f(?:ü|ue)r|zu)|kompatibel mit|f(?:ü|ue)r|pour|compatible avec|adapt(?:é|e) (?:à|a)|para|per)\\s+(?:the\\s+|de\\s+|den\\s+|die\\s+|le\\s+|la\\s+|alle\\s+|all\\s+)?(?:${names.join("|")})\\b`,
    "i",
  );
  // "Brand footmuff for Brand Fox" is the brand's own accessory: a title that starts with the brand is a branded offer.
  const startsWithBrand = new RegExp(`^\\W*(?:${names.join("|")})\\b`, "i").test(text);
  return !startsWithBrand && re.test(text);
}

/** Listing kind and dimensions (see AssessmentDimensions): what kind of offer, kept apart from the score. */
function listingDimensions(c: Candidate, brand: BrandProfile, a: Assessment): AssessmentDimensions {
  const text = `${c.title ?? ""} ${c.description ?? ""}`;
  const branded = namesBrandOrCore(c.title?.trim() ? c.title : urlWords(c.url), brand);
  const kind: ListingKind =
    a.category === "compatible_accessory"
      ? "compatible_accessory"
      : a.category === "secondhand_resale"
        ? "secondhand_resale"
        : a.category === "suspected_counterfeit_listing" || (branded && isWithinDomains(c.registrableDomain, HIGH_RISK_MARKETPLACES))
          ? "counterfeit_branded"
          : a.category === "suspected_copied_content"
            ? "design_or_photo_copy"
            : branded
              ? "branded_offer"
              : "generic";
  const fraudSignals: string[] = [];
  let fraud = 0;
  if (REPLICA_WORDS.test(text.toLowerCase()) && branded) {
    fraud += 50;
    fraudSignals.push("replica or copy wording");
  }
  if (kind === "counterfeit_branded" && isWithinDomains(c.registrableDomain, HIGH_RISK_MARKETPLACES)) {
    fraud += 20;
    fraudSignals.push("branded listing on a cross-border marketplace");
  }
  if (a.signals.some((x) => x.includes("less than half the brand's typical list price")) && kind !== "secondhand_resale") {
    fraud += 20;
    fraudSignals.push("price less than half the brand's list price");
  }
  const authorized = a.category === "official" || a.signals.includes("seller matches authorized list");
  return {
    brandRelevance: Math.min(100, (branded ? 60 : 0) + (photoVerified(c) ? 30 : 0) + (namesBrand(c.description, brand) ? 10 : 0)),
    fraudEvidence: Math.min(100, fraud),
    legitimacy: authorized ? 60 : kind === "secondhand_resale" ? 20 : 0,
    authorization: a.category === "official" ? "official" : authorized ? "authorized_list" : "unknown",
    listingKind: kind,
    fraudSignals,
    legitimacySignals: authorized ? ["seller matches the brand or its authorized list"] : kind === "secondhand_resale" ? ["second-hand trade"] : [],
  };
}

/**
 * Marketplace listing, kept apart into: a compatible third-party accessory, second-hand resale, a branded offer
 * (possibly counterfeit: replica wording, cross-border, far below price) and a design or photo copy (unbranded with
 * the official photo). Each is its own category or listingKind; none is a verdict.
 */
export function assessListing(c: Candidate, brand: BrandProfile): Assessment {
  const a = assessListingCore(c, brand);
  if (!["meta_ad", "social"].includes(listingSource(c))) a.dimensions = listingDimensions(c, brand, a);
  return a;
}

function listingSource(c: Candidate): "meta_ad" | "social" | "listing" {
  if (c.provenance.some((p) => p.source === "meta_ad_library") || (c.host === "adstransparency.google.com" && c.googleAds)) return "meta_ad";
  return isWithinDomains(c.registrableDomain, SOCIAL_DOMAINS) ? "social" : "listing";
}

function assessListingCore(c: Candidate, brand: BrandProfile): Assessment {
  if (c.provenance.some((p) => p.source === "meta_ad_library")) return assessMetaAd(c, brand);
  if (c.host === "adstransparency.google.com" && c.googleAds) return assessGoogleAdvertiser(c, brand);
  if (!c.provenance.some((p) => p.source === "dataforseo_google_shopping") && (isPlatformSearchPage(c.url) || isMarketplaceNonListing(c.url, c.registrableDomain)))
    return mk(
      "insufficient_evidence",
      10,
      [`search, category, blog or guide page on ${c.registrableDomain}, not a single listing (platforms create these for any search term)`],
      ["an individual listing that sells the brand"],
      "Optional: open the page and look for individual listings; a suspect listing can be added manually.",
    );
  if (isWithinDomains(c.registrableDomain, SOCIAL_DOMAINS)) return assessSocial(c, brand);
  const viaShopping = c.provenance.some((p) => p.source === "dataforseo_google_shopping");
  const wholesale = wholesaleSignals(`${c.title ?? ""} ${c.description ?? ""}`);
  const where = viaShopping ? "Google Shopping offer" : `platform result on ${c.registrableDomain}`;
  const signals = [where];
  if (c.seller && [brand.name, ...brand.aliases].some((n) => c.seller?.toLowerCase().trim() === n.toLowerCase()))
    return mk("official", 0, [...signals, `seller is the brand itself (${c.seller})`], [], "none");
  const text = `${c.title ?? ""} ${c.description ?? ""}`.toLowerCase();
  // Google's snippet can name the brand for a page whose listing is something else (hidden text, "related" blocks).
  // Image search providers often give a page without its title: then the URL's words ("/Little-Dutch-2498-…/dp/…")
  // stand in for it, and a listing whose title is unknown is never called "does not name the brand".
  const titleUnknown = !c.title?.trim();
  const brandInTitle = namesBrandOrCore(titleUnknown ? urlWords(c.url) : c.title, brand);
  const brandInSnippet = !brandInTitle && namesBrand(c.description, brand);
  const photo = photoVerified(c);
  const unrelatedWords = !photo && offTopic(text, brand);
  let score = 15;
  if (brandInTitle) {
    score += 10;
    signals.push("brand name in listing title");
  } else if (brandInSnippet) signals.push("brand name only in the search snippet, not in the listing title");
  else signals.push("brand name not in listing title (may be generic product)");
  const highRisk = brandInTitle && !unrelatedWords && isWithinDomains(c.registrableDomain, HIGH_RISK_MARKETPLACES);
  if (highRisk) {
    score += 20;
    signals.push(`branded listing on ${c.registrableDomain} (cross-border marketplace; brands rarely sell there themselves)`);
  }
  // Far below the brand's own list price (EUR; marketplace prices are often USD, close enough for a 50% test).
  const listPrices = brand.products.map((p) => p.price).filter((p): p is number => p !== undefined).sort((a, b) => a - b);
  const refPrice = listPrices[Math.floor(listPrices.length / 2)];
  if (brandInTitle && c.price !== undefined && c.price > 0 && refPrice && c.price < refPrice * 0.5) {
    score += 15;
    signals.push(`price ${c.price} ${c.currency ?? ""} is less than half the brand's typical list price (€${refPrice})`.replace("  ", " "));
  }
  if (c.seller) signals.push(`seller: ${c.seller}`);
  if (c.price !== undefined) signals.push(`price: ${c.price} ${c.currency ?? ""}`.trim());
  // Replica wording only counts when the listing names the brand ("Kopie Knuffel" on another brand's toy is no claim about ours).
  let category: ThreatCategory = "insufficient_evidence";
  if ((brandInTitle || brandInSnippet) && REPLICA_WORDS.test(text)) {
    score += 30;
    category = "suspected_counterfeit_listing";
    signals.push("replica/copy wording in listing");
  }
  // Naming the brand to say what a product fits, or reselling it second-hand, is normal trade: kept apart, below the
  // queue, unless replica wording says otherwise.
  if (category !== "suspected_counterfeit_listing" && brandInTitle && compatibleWith(c.title ?? text, brand) && !photoVerified(c))
    return mk("compatible_accessory", Math.min(score, 10), [...signals, "names the brand to say what the product fits (third-party accessory)"], [], "None, unless the listing also uses the brand's logo or photos as its own.");
  const secondhandMarket = isWithinDomains(c.registrableDomain, SECONDHAND_MARKETS);
  if (category !== "suspected_counterfeit_listing" && brandInTitle && (secondhandMarket || RESALE_WORDS.test(c.title ?? "")))
    return mk(
      "secondhand_resale",
      Math.min(score, 15),
      [...signals, secondhandMarket ? `on ${c.registrableDomain} (second-hand marketplace)` : "second-hand or refurbished wording", "resale of genuine products is normally lawful"],
      ["whether the item is genuine"],
      "None, unless the price or photos suggest a counterfeit.",
    );
  // Observed only: how the brand is offered says nothing on its own about authorization or authenticity.
  if (brandInTitle && wholesale.length) signals.push(`offered in bulk or as private label (${wholesale.slice(0, 3).join(", ")}): who supplies it is unknown`);
  // Google image search is discovery only: a listing counts as showing the brand's photo only when its images were
  // compared and one is the official photo. Resellers that name the brand normally use its official photos, so the
  // photo says most when the listing does not name the brand: a possible design or photo copy, or a counterfeit sold
  // under another name. A merely similar picture adds nothing (similar-looking products are not infringements).
  const crossBorder = isWithinDomains(c.registrableDomain, HIGH_RISK_MARKETPLACES);
  if (photo && !brandInTitle && titleUnknown)
    return mk(
      "insufficient_evidence",
      20,
      [...signals, photoSignal(c), "listing title unknown (not read yet): whether it names the brand is unknown"],
      ["the listing title and seller"],
      "Optional: open the listing; a later scan reads it.",
    );
  if (photo && !brandInTitle && !REPLICA_WORDS.test(text))
    return mk(
      "suspected_copied_content",
      crossBorder ? 40 : 35,
      [...signals, photoSignal(c), "listing does not name the brand", ...(crossBorder ? [`on ${c.registrableDomain} (cross-border marketplace)`] : [])],
      ["side-by-side comparison with the official product and photo", "whether the seller is a licensed partner or uses supplier photos"],
      "Operator: compare the listing photo with the official one (shown side by side); a copyright notice to the platform is possible if it is the brand's photo.",
    );
  if (photo) {
    score += highRisk ? 10 : 0;
    signals.push(highRisk ? `${photoSignal(c)} on a cross-border marketplace` : `${photoSignal(c)} (normal for a listing that names the brand)`);
  } else if (foundByPhoto(c)) signals.push(photoUnverifiedSignal(c));
  // Marketplace sweep: an AI model compared the thumbnail with the official product photos (advisory, stored apart
  // in facts.designCheck). It only routes: an unbranded listing with the brand's design is kept on the watchlist
  // instead of being dropped as "generic". A logo the AI reports is not trusted (in the trial it was always another
  // brand's), so it never lifts a listing into the review queue on its own.
  // Whether that is an infringement needs a human and a design right.
  const design = c.designCheck;
  if (design && !photo) {
    if (design.sameDesign && !brandInTitle) {
      // Kept on the watchlist, below the review queue, even when the model reports a visible logo: in the Secrid trial
      // (2026-12-10) 195 of 332 listings were "same design" (mostly generic pop-up card holders of other brands) and
      // the 12 "logo visible" ones all showed another brand's name. Reachable with the "Marketplace sweep" filter.
      return mk(
        "suspected_copied_content",
        crossBorder ? 28 : 25,
        [
          ...signals,
          "AI (advisory): same design as the brand's product",
          design.brandVisible ? "AI reports a logo or name in the photo (unreliable: check whose)" : "no brand name or logo visible according to the AI",
          "listing title does not name the brand",
        ],
        ["a registered design right (EU design) or other right covering this product", "side-by-side comparison with the official product", "whose logo or name is on the product"],
        "Optional: compare with the official product; action usually needs the brand's registered design.",
      );
    }
    signals.push(design.sameDesign ? "AI (advisory): same design as the brand's product" : "AI (advisory): a different design from the brand's product");
  }
  if (unrelatedWords) signals.push(OFF_TOPIC_SIGNAL);
  const authorizedSeller = c.seller && brand.authorizedDomains.some((a) => c.seller?.toLowerCase().includes(a.split(".")[0] ?? "\u0000"));
  if (authorizedSeller) return mk("potential_legitimate_reseller", 5, [...signals, "seller matches authorized list"], [], "None.");
  // Not about the brand: a listing that never names it in its title (a generic or competing product found by a search
  // for the brand), or one that names it but sells something outside the brand's products (insoles for "air up").
  // Kept as a record with its reason, out of every review list. A photo match or replica wording overrides this.
  if (!photo && category !== "suspected_counterfeit_listing") {
    // Found by image search but its images could not be read (blocked, login wall): unable to verify, kept on the
    // watchlist below review. Checked and not the photo: a similar picture of another product.
    if (!brandInTitle && foundByPhoto(c) && c.photoCheck?.verdict !== "no_copy")
      return mk("insufficient_evidence", Math.min(score, 20), signals, ["whether the listing shows the official photo (side by side)"], "Optional: compare the listing photo with the official one.");
    // A sweep listing whose design check failed or has not run yet is unknown, not unrelated: kept apart (below the
    // watchlist) and judged again by the next sweep.
    if (!brandInTitle && !design && c.provenance.some((p) => p.source === "market_sweep"))
      return mk(
        "insufficient_evidence",
        Math.min(score, 15),
        [...signals, c.designCheckError ? `design check failed (${c.designCheckError.reason}): not judged, retried next sweep` : "design check not done yet: not judged"],
        ["AI design comparison with the official product photos"],
        "None until the next sweep has compared it.",
      );
    if (!brandInTitle)
      return mk("unrelated_business", Math.min(score, 5), [...signals, brandInSnippet ? "brand only in the search snippet: the listing itself sells another or a generic product" : "listing does not name the brand: a generic or competing product"], [], "None.");
    // A name made of everyday words ("air up" insoles) is probably not the brand; a distinctive name probably is, and
    // the brand's product-word list may just be incomplete: kept, but below the review queue.
    if (unrelatedWords && isAmbiguousName(brand)) return mk("unrelated_business", Math.min(score, 10), [...signals, "names the brand's (everyday-word) name but sells another kind of product"], [], "None, unless the brand says otherwise.");
    if (unrelatedWords) return mk(category, Math.min(score, 20), [...signals, "kept below the review queue until a product word, photo or seller detail ties it to the brand's products"], ["what the listing sells"], "Optional: open the listing.");
  }
  return mk(
    category,
    score,
    signals,
    ["seller identity vs authorized-seller list", "official price/product comparison", "listing images vs official photos"],
    "Operator: check seller against authorized list; compare price and photos.",
  );
}

/** Domain marketplaces and brokers: a lookalike that lands there is for sale, not a shop. */
export const DOMAIN_BROKERS = [
  "fruits.co", "afternic.com", "sedo.com", "dan.com", "hugedomains.com", "atom.com", "squadhelp.com", "brandbucket.com", "undeveloped.com",
  "buydomains.com", "efty.com", "domainmarket.com", "sav.com", "uniregistry.com", "perfectdomain.com", "domainagents.com", "bodis.com",
];
/** A title that offers the domain itself for sale ("example.com is for sale", "Domein te koop", "Domain kaufen"). */
const FOR_SALE_TITLE = /\b(is|are) for sale\b|domain (name )?for sale|\bte koop\b|zu verkaufen|\bkaufen\b|à vendre|buy this domain|premium domain/i;
/** A title that can only mean the domain itself is for sale ("BrainstormCompute.com for sale"): enough on its own. */
const DOMAIN_FOR_SALE_TITLE = /\b[a-z0-9-]+\.[a-z]{2,}\s+(is\s+)?for sale\b|domain (name )?for sale|buy this domain|this domain (is|may be) for sale/i;

/** Country and market names in a domain label ("brand-belgium", "brandnederland", "brand-nl"). */
const COUNTRY_LABEL = /(nederland|netherlands|holland|belgi[eu]|belgique|belgien|deutschland|germany|osterreich|oesterreich|austria|schweiz|suisse|swiss|france|espana|spain|italia|italy|portugal|polska|sverige|danmark|denmark|norge|suomi|finland|ireland|europe|benelux|(?:^|-|[a-z]{4,})(?:nl|be|de|fr|uk|eu|at|ch|es|it|pl|se|dk|no|fi)$)/;

/** Phishing warning pages that hosts and CDNs put in front of a site they flagged. */
const PHISHING_INTERSTITIAL = /suspected phishing|phishing (site|warning)|deceptive site ahead|this site has been reported as unsafe/i;

/** Second-hand, refurbished and pre-owned trade, in a title, description, domain or listing. */
export const RESALE_WORDS = /refurbished|refurb\b|second[- ]?hand|pre-?owned|pre-?loved|tweedehands|2dehands|gebraucht|occasion\b|reconditioned|seconde main|d'occasion|used condition|\bgebrauchte?\b/i;

/** Highest priority for a site whose content nobody has seen: just under the review queue (30). */
export const WATCHLIST_MAX = 29;
/** Highest priority for a newly registered brand-named domain whose content is hidden from us: review, not proof. */
export const URGENT_UNSEEN_MAX = 40;

/** HTTP answers that mean "not for you" rather than "not here". */
const BLOCKED_STATUS = new Set([401, 403, 406, 429, 503]);

/** Domain assessment, plus whether the site is seen running Google ads (more reach, so more harm if it is fake). */
export function assessDomainCandidate(c: Candidate, brand: BrandProfile, now = Date.now()): Assessment {
  c.availability = availabilityOf(c);
  const a = withEarlierEvidence(c, brand, assessDomain(c, brand, now), now);
  a.dimensions = domainEvidence(c, brand, now);
  const ads = c.googleAds?.creatives.length ?? 0;
  if (!ads || a.category === "official" || a.score < 30) return a;
  const adv = c.googleAds?.advertisers[0];
  return { ...a, score: Math.min(100, a.score + 5), signals: [...a.signals, `runs Google ads: ${ads}${ads >= 40 ? "+" : ""} in the Ads Transparency Center${adv ? ` (advertiser "${adv.name}"${adv.verified ? ", verified by Google" : ""})` : ""}`] };
}

function assessDomain(c: Candidate, brand: BrandProfile, now: number): Assessment {
  const signals: string[] = [];
  const missing: string[] = [];
  const d = c.registrableDomain;
  const page = c.page;
  const official = [...brand.officialDomains];

  if (isWithinDomains(d, official)) return mk("official", 0, ["listed as official domain"], [], "none");
  if (isWithinDomains(d, brand.authorizedDomains))
    return mk("authorized_or_brand_owned", 0, ["listed as authorized/brand-owned domain"], [], "none");
  if (isWithinDomains(d, brand.officialLinked))
    return mk("authorized_or_brand_owned", 0, ["linked from the brand's official site (run or endorsed by the brand)"], ["whether the brand runs this site itself or authorizes it"], "None, unless the brand says otherwise.");

  if (isWithinDomains(d, KNOWN_RETAILERS))
    return mk(
      "potential_legitimate_reseller",
      5,
      ["established retailer (known-retailer list)"],
      ["whether the brand authorizes this retailer"],
      "None, unless the brand says this retailer is not authorized.",
    );

  const finalHost = page?.finalUrl ? hostOf(page.finalUrl) : null;
  if (finalHost && isWithinDomains(finalHost, official))
    return mk(
      "authorized_or_brand_owned",
      2,
      [`redirects to official site (${finalHost})`],
      ["confirm with brand that this is their defensive registration"],
      "Ask brand to confirm ownership; add to authorized list.",
    );

  let score = 0;
  const kind = c.provenance.find((p) => p.source === "permutation_dns")?.detail;
  const label = d.split(".")[0] ?? "";
  const exactToken = brand.domainTokens.some((t) => label.replace(/-/g, "") === t.replace(/-/g, ""));
  if (exactToken) {
    score += 20;
    signals.push("domain label equals brand name on another TLD");
  } else if (kind === "typo") {
    score += 15;
    signals.push("domain is a typo-variant of brand name");
  } else if (matchesBrandToken(d, brand.domainTokens)) {
    score += 10;
    signals.push("domain contains brand name");
  } else {
    const q = c.provenance.find((p) => p.source.startsWith("dataforseo") || p.source.startsWith("serpapi") || p.source === "gcv_web_detection" || p.source === "reverse_ip");
    signals.push(
      q && isPhotoSource(q.source)
        ? `found via ${PHOTO_SOURCE_LABEL[q.source] ?? "image search"} for an official product photo`
        : q?.source === "reverse_ip"
          ? `found on the same server as a suspicious site (${q.detail ?? q.query}); a shared server alone proves nothing`
          : q
            ? `found via search: ${q.query}`
            : "found via feed/manual input",
    );
  }
  if (/outlet|sale|korting|uitverkoop|discount|clearance|deals|factory|official|shop|store|kopen|kaufen/.test(label)) {
    score += 10;
    signals.push(`commerce/discount word in domain (${label})`);
  } else if (COUNTRY_LABEL.test(label)) {
    score += 5;
    signals.push(`country or market name next to the brand in the domain (${label}), a common fake-shop pattern`);
  }

  // Relationships (shared tracking id, shop kit, the same company's sites in other countries) are recorded, not
  // scored: they raise the priority only through a related site with fraud evidence of its own ("related_suspect").
  for (const h of c.clusterHints ?? []) {
    if (h.startsWith("brand_portfolio:")) {
      score -= 15;
      missing.push("brand confirmation that this domain is theirs");
    } else if (h.startsWith("campaign:")) score += 10;
    else if (h.startsWith("related_suspect:")) score += 15;
    signals.push(h);
  }

  const regAt = c.domain?.registeredAt ? Date.parse(c.domain.registeredAt) : NaN;
  if (!Number.isNaN(regAt)) {
    const ageDays = Math.round((now - regAt) / DAY);
    if (ageDays < 30) {
      score += 25;
      signals.push(`registered ${ageDays} days ago`);
    } else if (ageDays < 180) {
      score += 15;
      signals.push(`registered ${ageDays} days ago`);
    } else signals.push(`registered ${(ageDays / 365).toFixed(1)} years ago`);
  } else missing.push("registration date (RDAP unavailable for this TLD or redacted)");
  const holds = (c.domain?.eppStatus ?? []).filter((x) => /hold/.test(x));
  if (holds.length) signals.push(`registry status: ${holds.join(", ")} (switched off by the registrar or registry; not proof of fraud, nor of removal)`);

  if (!c.domain?.resolves) {
    return mk("no_website", Math.min(score, 25), [...signals, "no A record"], missing, "Watchlist: re-check later; no action possible.");
  }
  if (c.domain?.archivedSnapshot) signals.push(`public archive snapshot exists (${c.domain.archivedSnapshot.timestamp.slice(0, 8)})`);
  // The host or CDN itself shows a phishing warning instead of the site (Cloudflare "Suspected Phishing"): a dated
  // external security warning. Strong for a brand-named domain; never our own verdict and never proof by itself.
  if (page && PHISHING_INTERSTITIAL.test(`${page.title ?? ""}`) && matchesBrandToken(d, brand.domainTokens)) {
    return mk(
      "suspected_impersonation",
      Math.min(Math.max(score + 25, 45), 70),
      [...signals, `the host shows its own phishing warning instead of the site ("${(page.title ?? "").slice(0, 60)}"): an external security warning on a brand-named domain`],
      [...missing, "what the site showed before the warning (archive, urlscan)"],
      "Record the warning (screenshot) and check the archive; a takedown may already be under way at the host.",
    );
  }
  const challenge = page?.challengeSignals?.length ? page.challengeSignals : undefined;
  if (page?.inactiveSignals?.length && !challenge) {
    return mk(
      "inactive_or_suspended",
      Math.min(score, 30),
      [...signals, `inactive/suspended page: ${page.inactiveSignals.slice(0, 2).join(", ")}`],
      [...missing, "historical content (check archive snapshot)"],
      "Historical, not currently active: keep on watchlist; check archive for past abuse.",
    );
  }
  if (page?.error && /handshake|tlsv1_alert|alert_/i.test(page.error))
    signals.push("TLS handshake refused: the host has no site set up for this name (e.g. a shop removed from its platform); status unknown, not proof of removal");
  else if (page?.error?.includes("tls")) signals.push("TLS certificate invalid (expired, mismatched or self-signed)");
  if (!page || page.error || page.httpStatus >= 400 || page.httpStatus === 0 || c.retrieval !== "retrieved" || challenge) {
    missing.push("page content (fetch failed or blocked)");
    const blockedSignals = [
      ...signals,
      challenge ? `bot check page instead of the site (${challenge.slice(0, 2).join(", ")}): content not seen` : page?.error ? `fetch: ${page.error}` : `http ${page?.httpStatus ?? "n/a"}`,
    ];
    // A domain carrying the brand name that refuses our scanner (403/401/429/503 or a refused connection) is worth a
    // human look: fake shops often show their page only to ordinary visitors. Not a verdict; it only reaches review.
    const portfolio = (c.clusterHints ?? []).some((h) => h.startsWith("brand_portfolio:"));
    const brandInDomain = exactToken || kind === "typo" || matchesBrandToken(d, brand.domainTokens);
    const refused = page ? Boolean(challenge) || BLOCKED_STATUS.has(page.httpStatus) || /refused|reset|timeout/i.test(page.error ?? "") : false;
    // Typo variants of short brand names (label of 7 letters or fewer) are often real words or old unrelated sites (doper.com, ratboy.com) behind a
    // bot wall; one that has existed for years gets no boost for refusing us.
    const snapAt = c.domain?.archivedSnapshot ? Date.parse(c.domain.archivedSnapshot.timestamp.replace(/^(\d{4})(\d{2})(\d{2}).*/, "$1-$2-$3")) : NaN;
    const shortLabel = label.replace(/-/g, "").length <= 7;
    const longEstablished = shortLabel && ((!Number.isNaN(regAt) && now - regAt >= 3 * 365 * DAY) || (!Number.isNaN(snapAt) && now - snapAt >= 3 * 365 * DAY));
    if (kind === "typo" && longEstablished) blockedSignals.push("typo variant that has existed for years (often an unrelated site)");
    // Refusing us alone keeps a brand-named domain on the watchlist (25); it reaches the review queue only with another
    // signal (young domain, sale or shop word, look-alike campaign or shop kit). Content unseen is not evidence either way.
    if (brandInDomain && refused && !portfolio && !(kind === "typo" && longEstablished)) {
      blockedSignals.push("site refuses our scanner while the domain carries the brand name (content unseen: watchlist)");
      score = Math.max(score + 10, 25);
    }
    // Without any content (ours, archived or a public scan) the only signals are the name and registration data: never
    // enough for the review queue on their own. Watchlist (max 29) until a screenshot or earlier copy shows the site.
    // Urgency is not evidence: a brand-named domain registered in the last 6 months that hides its content from us is
    // exactly what a fresh fake shop looks like, so it is checked first (review queue, max URGENT_UNSEEN_MAX), still
    // as "insufficient evidence": nothing about the site itself has been seen.
    const recent = !Number.isNaN(regAt) && now - regAt < 180 * DAY;
    // The name must lead the domain ("brand-nl", "brandsale"): a token inside another word ("…rainstorm") is no brand use.
    const leadsWithBrand = brand.domainTokens.some((t) => label.replace(/-/g, "").startsWith(t.replace(/-/g, "")));
    if (leadsWithBrand && refused && recent && !portfolio && kind !== "typo") {
      blockedSignals.push("newly registered brand-named domain that hides its content from scanners: check it first (screenshot), nothing seen yet");
      return mk("insufficient_evidence", Math.min(Math.max(score, 35), URGENT_UNSEEN_MAX), blockedSignals, missing, "Urgent: capture a screenshot via urlscan.io (or an isolated browser) to see the site.");
    }
    if (score >= WATCHLIST_MAX) blockedSignals.push(`content unseen: watchlist (max ${WATCHLIST_MAX}) until a screenshot, archive copy or public scan shows what the site does`);
    return mk("insufficient_evidence", Math.min(score, WATCHLIST_MAX), blockedSignals, missing, "Watchlist: capture a screenshot via urlscan.io (or an isolated browser) to see the site.");
  }
  // A domain-sale page wins over shop markers: brokers have their own checkout ("Buy now", cart) for the domain itself.
  const atBroker = finalHost !== null && isWithinDomains(finalHost, DOMAIN_BROKERS);
  const forSaleTitle = FOR_SALE_TITLE.test(page.title ?? "");
  if (atBroker || DOMAIN_FOR_SALE_TITLE.test(page.title ?? "") || (page.parkedSignals.length && (forSaleTitle || page.shopSignals.length === 0))) {
    const why = atBroker ? `redirects to a domain marketplace (${finalHost})` : forSaleTitle ? "page title offers the domain for sale" : "parked/for-sale/placeholder page";
    return mk("parked_or_for_sale", Math.min(score, 25), [...signals, why], missing, "Watchlist: monitor for activation.");
  }
  // Redirected to another, non-official site: the content we read is that site's, so judge it by that site's name.
  const servingDomain = finalHost ? (registrableDomain(finalHost) ?? d) : d;
  const offSite = servingDomain !== d;
  if (offSite) signals.push(`redirects to ${servingDomain}: the content assessed below is that site's`);
  const photo = foundByPhoto(c);
  const pageText = `${page.title ?? ""} ${page.description ?? ""}`;
  if (page.brandMentions === 0 && photo) {
    // Google image search also returns visually similar pictures: only a verified match counts as the brand's photo.
    const check = c.photoCheck;
    if (check && check.compared > 0 && !check.matched)
      return mk(
        "unrelated_business",
        10,
        [...signals, `Google image search: a similar picture only; the official photo is not on the page (${check.compared} images compared)`, "page does not name the brand"],
        [],
        "Dismiss unless content changes.",
      );
    if (!check?.matched)
      return mk(
        "insufficient_evidence",
        Math.min(score, 20),
        [...signals, photoUnverifiedSignal(c), "page does not name the brand"],
        ["whether the page shows the official photo"],
        "Operator: compare the page's images with the official photo.",
      );
    signals.push(`the official photo is on the page (${VIA[check.via ?? ""] ?? "image comparison"}; hash differences ${check.bestDistance}/${check.bestPDistance ?? "?"} of 64)`);
    // A site registered 15+ years ago (e.g. a big brand's own store) is rarely a copier of a smaller brand.
    const established = !Number.isNaN(regAt) && now - regAt >= 15 * 365 * DAY;
    if (established) signals.push(`domain registered ${Math.floor((now - regAt) / (365 * DAY))} years ago (long-established site)`);
    // The brand's photo on a page that does not name the brand: possibly sold under another name.
    const shop = page.shopSignals.length > 0;
    const extra = [
      ...(shop ? [`webshop markers: ${page.shopSignals.slice(0, 4).join(", ")}`] : []),
      ...(page.discountSignals.length ? [`discount language: ${page.discountSignals.slice(0, 4).join(", ")}`] : []),
    ];
    return mk(
      "suspected_copied_content",
      Math.min(score + 15 + (shop ? 20 : 0) + (page.discountSignals.length ? 10 : 0) - (established ? 25 : 0), 60),
      [...signals, photoSignal(c), "page does not name the brand", ...extra],
      [...missing, "side-by-side comparison with the official photo", "whether the brand licensed the photo"],
      "Operator: compare the photo with the official one. If it is the brand's photo, a copyright notice to the host or platform is possible.",
    );
  }
  if (page.brandMentions === 0) {
    // A domain named after the brand whose page shows nothing of it now (a warning, placeholder or emptied page) is not
    // cleared: kept below review, not dismissed. Other domains without the brand are unrelated.
    if (matchesBrandToken(d, brand.domainTokens) && page.shopSignals.length === 0)
      return mk("insufficient_evidence", Math.min(score, 20), [...signals, `page does not mention the brand now${page.title ? ` (title: "${page.title.slice(0, 80)}")` : ""}`], ["what the site showed before (archive)"], "Watchlist: re-check later.");
    return mk("unrelated_business", Math.min(score, 10), [...signals, "page does not mention the brand"], [], "Dismiss unless content changes.");
  }

  const young = !Number.isNaN(regAt) && now - regAt < 365 * DAY;
  // A tie (shared id or shop kit) to a site with fraud evidence of its own; a tie alone is a relationship only.
  const shopKit = (c.clusterHints ?? []).some((h) => h.startsWith("related_suspect:"));
  // Coupon/deal sites mention the brand a lot but sell nothing themselves. Kept (low score, own label), never dropped;
  // a young domain or a shared shop kit overrides this, so a fake shop with "kortingscode" in its title still surfaces.
  // A shop kit shared by sites registered 15+ years ago is a publisher's own platform (two magazines of one
  // publisher share one coupon section), not a fake-shop kit.
  const longEstablished = !Number.isNaN(regAt) && now - regAt >= 15 * 365 * DAY;
  if (COUPON_TITLE.test(page.title ?? "") && !young && (!shopKit || longEstablished)) {
    return mk(
      "coupon_or_deal_site",
      Math.min(score, 15),
      [...signals, "page title is about discount codes or vouchers"],
      [],
      "Usually harmless. Check only if the site sells the products itself.",
    );
  }

  // Only a shop platform's name in the HTML (e.g. a WordPress site with the WooCommerce plugin) is no sign that it sells anything.
  const sells = page.shopSignals.some((s) => !/^(woocommerce|shopify|cdn\.shopify\.com)$/i.test(s));
  // Everyday-word brand names ("air up", "Rains") need product context even on a shop: "Rains Plumbing" sells, but not this.
  if (offTopic(pageText, brand) && !photo && page.officialLinks === 0 && (!sells || isAmbiguousName(brand))) {
    return mk(
      "unrelated_business",
      Math.min(score, 10),
      [...signals, "same/similar name but no product-category overlap in title/description, no shop markers"],
      [],
      "Likely unrelated business with a similar name; dismiss unless content changes.",
    );
  }
  signals.push(`brand mentioned ${page.brandMentions}x on page`);
  const titleHasBrand = [brand.name, ...brand.aliases].some((n) => (page.title ?? "").toLowerCase().includes(n.toLowerCase()));
  if (titleHasBrand) {
    score += 15;
    signals.push("brand name in page title");
  }
  if (page.officialLinks > 0) {
    score += 10;
    signals.push(`${page.officialLinks} links/assets point to official domain (possible copied content or hotlinking)`);
  }
  if (page.shopSignals.length) {
    score += 20;
    signals.push(`webshop markers: ${page.shopSignals.slice(0, 4).join(", ")}`);
  }
  if (page.discountSignals.length) {
    score += 10;
    signals.push(`discount language: ${page.discountSignals.slice(0, 4).join(", ")}`);
  }
  if (photoVerified(c)) {
    score += 15;
    signals.push(photoSignal(c));
  } else if (photo) signals.push(photoUnverifiedSignal(c));
  const cheap = farBelowMarket(page.products);
  if (cheap.length >= 2 || (cheap.length === 1 && (page.products?.length ?? 0) <= 2)) {
    score += 15;
    const worst = Math.max(...cheap.map((p) => pctBelowReference(p) ?? 0));
    const ref = cheap.some((p) => p.official) ? "the brand's own or market price" : "the market price";
    signals.push(`${cheap.length} product(s) at least ${FAR_BELOW_PCT}% below ${ref} (up to ${worst}%)`);
  }
  missing.push("screenshot", "comparison against official prices/images", "payment/contact details review");

  const brandNamedDomain = matchesBrandToken(servingDomain, brand.domainTokens) !== null;
  // Established, identifiable merchants: years of history plus a company or VAT number and a contact address on the
  // shop's own domain. Fake shops copy registration numbers, but rarely have years of archive history as well.
  const snapAt = c.domain?.archivedSnapshot ? Date.parse(c.domain.archivedSnapshot.timestamp.replace(/^(\d{4})(\d{2})(\d{2}).*/, "$1-$2-$3")) : NaN;
  const yearsOld = Math.max(Number.isNaN(regAt) ? 0 : (now - regAt) / (365 * DAY), Number.isNaN(snapAt) ? 0 : (now - snapAt) / (365 * DAY));
  const sf = page.shopFacts;
  const identified = Boolean(sf && (sf.kvk.length || sf.vat.length) && !sf.freeMailContact && sf.emailDomains.some((e) => isWithinDomains(e, [servingDomain])));
  if (page.shopSignals.length && !shopKit && yearsOld >= 3 && identified) {
    return mk(
      "potential_legitimate_reseller",
      Math.min(score, 25),
      [...signals, `established merchant: ${Math.floor(yearsOld)}+ years of history, ${sf?.kvk.length ? "KvK" : "VAT"} number and a contact address on its own domain`],
      [...missing, "whether the brand authorizes this reseller"],
      "Check against the authorized-seller list; not a fake-shop pattern.",
    );
  }
  // Brand relevance (brand in title or domain, a shop) is not fraud evidence: a fake-webshop suspicion needs observed
  // fraud indicators (see evidence.ts). Without them, a brand-named shop with legitimacy signals is most likely a
  // regional distributor or long-standing reseller; whether the brand authorizes it is the brand's to say.
  const ev = domainEvidence(c, brand, now);
  if (page.shopSignals.length && titleHasBrand && ev.fraudEvidence >= FRAUD_MIN && (young || shopKit || ev.legitimacy < LEGIT_MIN || ev.fraudEvidence >= 2 * FRAUD_MIN)) {
    return mk("suspected_fake_webshop", Math.min(score, 100), [...signals, `fraud evidence: ${ev.fraudSignals.join("; ")}`], missing, "Operator review with screenshot; check imprint/KvK and payment methods.");
  }
  // Second-hand and refurbished trade names the brand to say what it resells: not a fake-shop pattern by itself.
  if (page.shopSignals.length && ev.fraudEvidence < FRAUD_MIN && RESALE_WORDS.test(`${d} ${page.title ?? ""}`)) {
    return mk(
      "secondhand_resale",
      Math.min(score, 25),
      [...signals, "second-hand or refurbished trade (resale of genuine products is normally lawful)", ev.fraudSignals.length ? `weak signals only: ${ev.fraudSignals.join("; ")}` : "no fraud indicators observed"],
      [...missing, "whether the products are genuine", "whether the brand objects to its name in the domain"],
      "Usually none; check only if the brand objects to its name in the domain or doubts the goods are genuine.",
    );
  }
  if (page.shopSignals.length && ev.fraudEvidence < FRAUD_MIN && ev.legitimacy >= LEGIT_MIN) {
    const distributor = brandNamedDomain;
    return mk(
      "potential_legitimate_reseller",
      Math.min(score, 25),
      [
        ...signals,
        `established business: ${ev.legitimacySignals.join("; ")}`,
        ev.fraudSignals.length ? `weak signals only: ${ev.fraudSignals.join("; ")}` : "no fraud indicators observed",
        ...(distributor ? ["brand-named domain of an established business: typically a regional distributor or licensed partner"] : []),
      ],
      [...missing, distributor ? "whether the brand appoints this company as distributor (ask the brand)" : "whether the brand authorizes this reseller"],
      distributor ? "Ask the brand whether this is its distributor; add it to the authorized list if so." : "Check against the authorized-seller list; not a fake-shop pattern.",
    );
  }
  if (page.shopSignals.length && !young && !shopKit && (page.otherBrandsHint > 0 || !brandNamedDomain)) {
    // Long-established stores stay below the review-queue threshold (30); newer ones stay in it. Some registries (.nl,
    // .be) give no registration date: years of public archive history count as well.
    // A multi-brand store without the brand in its domain whose age nobody knows (no RDAP date, no archive history) is
    // the ordinary reseller case; a known young age keeps it in review.
    const established = yearsOld >= 2 || (!brandNamedDomain && Number.isNaN(regAt) && Number.isNaN(snapAt));
    return mk(
      "potential_legitimate_reseller",
      Math.min(score, established ? 25 : 35),
      [...signals, "multi-brand store markers"],
      established ? [...missing, "archive history (rules out an expired-domain takeover)"] : missing,
      "Check against authorized seller list.",
    );
  }
  if (titleHasBrand && !page.shopSignals.length && ev.fraudEvidence < FRAUD_MIN && ev.legitimacy >= 35) {
    return mk(
      "insufficient_evidence",
      Math.min(score, 25),
      [...signals, `long-standing site without a shop and without fraud indicators (${ev.legitimacySignals.join("; ")}): often the brand's own old or defensive domain, or an information site`],
      [...missing, "who owns the domain (ask the brand)"],
      "Watchlist: ask the brand whether the domain is theirs.",
    );
  }
  if (titleHasBrand) {
    return mk("suspected_impersonation", Math.min(score, 80), signals, missing, "Operator review: does the site present itself as the brand?");
  }
  if (photoVerified(c)) return mk("suspected_copied_content", Math.min(score, 60), signals, [...missing, "whether the brand licensed the photo"], "Operator: compare the photo with the official one; check who runs the site.");
  return mk("insufficient_evidence", Math.min(score, 45), signals, missing, "Operator review.");
}

/** Current reachability from observed facts only. Separate from the threat assessment. */
export function availabilityOf(c: Candidate): Availability {
  const p = c.page;
  if (!c.domain && !p) return "unknown";
  if (c.domain && !c.domain.resolves) return "no_dns";
  if (!p) return c.retrieval === "retrieved" ? "online" : "unknown";
  if (p.challengeSignals?.length) return "bot_check";
  if (p.httpStatus === 0 && !p.error) return "error";
  if (p.inactiveSignals?.length) return "no_site";
  if (p.error) {
    if (/handshake|alert_|tlsv1/i.test(p.error)) return "no_site";
    if (/refused|reset|http 40[13]|403/i.test(p.error)) return "blocked";
    if (/not found|enotfound|does not resolve/i.test(p.error)) return "no_dns";
    return "error";
  }
  if (p.httpStatus === 404 || p.httpStatus === 410) return "removed";
  if ([401, 403, 406, 429].includes(p.httpStatus)) return "blocked";
  if (p.httpStatus === 503) return "blocked";
  if (p.httpStatus >= 500) return "error";
  if (p.parkedSignals.length && !p.shopSignals.length) return "parked";
  return c.retrieval === "retrieved" ? "online" : "unknown";
}

const AVAILABILITY_TEXT: Record<Availability, string> = {
  online: "online",
  blocked: "the site refuses our scanner (blocked)",
  bot_check: "a bot check is shown instead of the site",
  no_dns: "the domain no longer resolves",
  no_site: "the host has no site for this name any more",
  removed: "the page is gone (404/410)",
  parked: "now a parking or for-sale page",
  error: "the site did not answer (timeout or server error)",
  unknown: "not checked",
};

const NOT_THREAT: ThreatCategory[] = ["official", "authorized_or_brand_owned", "potential_legitimate_reseller", "coupon_or_deal_site"];

/**
 * A site we cannot read now is neither safe nor proven fraudulent. When it is unreachable, blocked or gone, the
 * assessment falls back on what was seen before, with dates: our own last good read (lastGoodPage) or public urlscan.io
 * scans whose title named the brand. An empty response never erases earlier evidence; the reason says what is current.
 */
export function withEarlierEvidence(c: Candidate, brand: BrandProfile, now: Assessment, at = Date.now()): Assessment {
  const avail = c.availability ?? availabilityOf(c);
  if (NOT_THREAT.includes(now.category) || avail === "unknown") return now;
  // A live page counts as "current" only when it still shows the brand or a shop; an empty or changed page does not erase
  // earlier evidence (a warning page, a blank page, a redirect loop).
  if (avail === "online" && (c.page?.brandMentions ?? 0) > 0) return now;
  const current = `now: ${AVAILABILITY_TEXT[avail]}`;
  if (c.lastGoodPage) {
    const { seenAt, ...page } = c.lastGoodPage;
    const past = assessDomain({ ...c, page, retrieval: "retrieved", domain: c.domain ? { ...c.domain, resolves: true } : c.domain, lastGoodPage: undefined }, brand, at);
    if (past.score > now.score && !NOT_THREAT.includes(past.category) && past.category !== "unrelated_business") {
      return {
        ...past,
        signals: [current, page.via === "archive" ? `content below is from the public archive copy (web.archive.org) of ${seenAt.slice(0, 10)}` : `content below was read by us on ${seenAt.slice(0, 10)}`, ...past.signals],
        missingEvidence: [...past.missingEvidence, "current state of the site (re-check before any complaint)"],
        nextStep: "Earlier evidence kept. Re-check (urlscan / isolated browser); a gone site may still be listed as historical.",
      };
    }
  }
  const shopWords = /shop|store|outlet|sale|korting|rabatt|soldes|% off|-\d{2}\s?%|official|offizi|officieel|kopen|kaufen/i;
  const seen = (c.urlscanSeen ?? []).filter(
    (s) =>
      namesBrand(s.title, brand) &&
      // A title that is only the host name ("brand.es") is what browsers show for an empty or error page: no content.
      !isHostTitle(s.title, c) &&
      !/just a moment|security checkpoint|attention required|prohibited ip|parked|for sale/i.test(s.title ?? "") &&
      // Everyday-word names need the brand's product or a shop word in that title too ("Airup Center : Annecy" is not it).
      (!isAmbiguousName(brand) || productTerms(s.title ?? "", brand).length > 0 || shopWords.test(s.title ?? "")) &&
      // The same title as the live page we read now adds nothing that the current assessment has not already judged.
      !(avail === "online" && c.page?.title && foldText(c.page.title) === foldText(s.title ?? "")),
  );
  const first = seen[0];
  if (!first) return now;
  const brandHost = matchesBrandToken(c.host, brand.domainTokens) !== null;
  const shopTitle = shopWords.test(first.title ?? "");
  let score = 30 + (brandHost ? 10 : 0) + (shopTitle ? 10 : 0);
  const young = first.domainAgeDays !== undefined && first.domainAgeDays < 365;
  const signals = [
    current,
    `urlscan.io public scan on ${first.at.slice(0, 10)}: page title "${(first.title ?? "").slice(0, 120)}" (third-party observation; screenshot ${first.screenshot ?? first.resultUrl})`,
  ];
  if (brandHost) signals.push("host name carries the brand");
  if (shopTitle) signals.push("title presents a shop or sale");
  if (young) {
    score += 5;
    signals.push(`domain was ${first.domainAgeDays} days old at that scan`);
  }
  if (score <= now.score) return { ...now, signals: [...now.signals, signals[1] as string] };
  return mk(
    "suspected_impersonation",
    Math.min(score, 55),
    [...signals, ...now.signals.filter((x) => !x.startsWith("fetch:") && !x.startsWith("http "))],
    ["current page content", "our own screenshot of the site", ...now.missingEvidence],
    "Open the urlscan.io result and screenshot; re-check the site before any complaint.",
  );
}

/** Whether a page title is nothing but the site's own host or domain name. */
function isHostTitle(title: string | undefined, c: Candidate): boolean {
  const t = (title ?? "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "");
  return t === c.host.toLowerCase().replace(/^www\./, "") || t === c.registrableDomain.toLowerCase();
}

function mk(category: Assessment["category"], rawScore: number, signals: string[], missingEvidence: string[], nextStep: string): Assessment {
  return { category, score: Math.max(0, rawScore), signals, missingEvidence, nextStep };
}

// A "potential legitimate reseller" is not confirmed as authorized: it stays reviewable (unverified), never dismissed.
const DISMISSED: ThreatCategory[] = ["official", "authorized_or_brand_owned", "unrelated_business", "coupon_or_deal_site", "compatible_accessory"];
const DORMANT: ThreatCategory[] = ["no_website", "inactive_or_suspended", "parked_or_for_sale"];

/**
 * The list a finding belongs on (see Lane). "active" needs a live page we actually read; listings, ads and social
 * results are search data only and stay "unverified" until a person or a screenshot confirms them.
 */
export function laneOf(c: Candidate): Lane {
  const a = c.assessment;
  if (!a) return "unverified";
  if (DISMISSED.includes(a.category) || c.listing?.duplicateOf) return "dismissed";
  if (DORMANT.includes(a.category)) return "historical";
  // A threat seen earlier on a site that is gone now: intelligence, not an active target.
  if (a.category.startsWith("suspected_") && c.availability && ["no_dns", "no_site", "removed", "parked"].includes(c.availability)) return "historical";
  const readLivePage = c.retrieval === "retrieved" && !c.page?.error && !c.page?.challengeSignals?.length && !isWithinDomains(c.registrableDomain, PLATFORM_DOMAINS);
  return readLivePage && a.category.startsWith("suspected_") ? "active" : "unverified";
}

/** Assessment of a search-found page that this scan did not fetch (over the fetch cap): explicit, never silent. */
export function deferredAssessment(c: Candidate, reason: string): Assessment {
  return mk("insufficient_evidence", 0, [`not inspected: ${reason}`, ...(c.title ? [`search title: ${[...c.title].slice(0, 120).join("")}`] : [])], ["page content"], "None now: a later scan inspects it.");
}

