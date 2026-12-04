import { hostOf, isWithinDomains, registrableDomain } from "./normalize";
import { matchesBrandToken } from "./permutations";
import { FAR_BELOW_PCT, farBelowMarket, pctBelowReference } from "./priceCheck";
import { KNOWN_RETAILERS } from "./retailers";
import type { Assessment, BrandProfile, Candidate, Lane, ListingFacts, ThreatCategory } from "./types";

const DAY = 86_400_000;

/** Words in a page title that mark a discount-code / voucher site (they list codes, they don't sell the product). */
export const COUPON_TITLE = /kortingscode|actiecode|promocode|promotiecode|couponcode|coupon|voucher|cashback|waardebon|gutschein|code promo/i;

/**
 * Deterministic assessment from observed facts only. The score is an investigation priority,
 * not a probability of infringement. Nothing here establishes fraud or legal infringement.
 */
export const MARKETPLACE_DOMAINS = [
  "amazon.nl", "amazon.de", "amazon.com.be", "amazon.fr", "amazon.com", "amazon.co.uk", "bol.com", "ebay.com", "ebay.nl", "ebay.de",
  "marktplaats.nl", "2dehands.be", "aliexpress.com", "temu.com", "alibaba.com", "etsy.com", "vinted.nl", "vinted.be", "kaufland.de",
  "cdiscount.com", "allegro.pl", "shein.com", "fruugo.nl", "wish.com", "dhgate.com", "joom.com", "made-in-china.com", "lightinthebox.com",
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
  return { platform: c.registrableDomain, productId: listingKey(c.url)?.split(":")[1], wholesaleSignals: w.length ? w : undefined };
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

/** The brand has product-category words and none of them occurs in the text (the brand name itself does not count). */
export function offTopic(text: string, brand: BrandProfile): boolean {
  if (!brand.categoryTerms.length) return false;
  let t = text.toLowerCase();
  // The brand name itself is no evidence, even when it contains a product word ("Fixture Toys Landscaping").
  for (const n of [brand.name, ...brand.aliases]) t = t.split(n.toLowerCase()).join(" ");
  return !brand.categoryTerms.some((term) => t.includes(term.toLowerCase()));
}
const OFF_TOPIC_SIGNAL = "none of the brand's product words in title or snippet (probably another product or meaning of the name)";

/** Text without decorations: "L͎i͎t͎t͎l͎e͎" and mathematical bold letters become plain "Little". */
export const plainText = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "");

/** Social platforms: public posts/profiles found by search, assessed from search data only (never fetched). */
export const SOCIAL_DOMAINS = ["instagram.com", "facebook.com", "tiktok.com"];

const PHOTO_SIGNAL = "Google image search: shows one of the brand's official product photos";
/** Whether a candidate was found by searching one of the brand's official product photos. */
export const foundByPhoto = (c: Candidate) => c.provenance.some((p) => p.source === "dataforseo_search_by_image");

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
  if (h && officialHandles(brand, platform).includes(h))
    return mk("authorized_or_brand_owned", 0, [...signals, `@${handle} is linked from the brand's official site or listed as its own account`], [], "None.");
  const raw = `${c.title ?? ""} ${c.description ?? ""}`;
  const text = plainText(raw).toLowerCase();
  let score = 15;
  let category: ThreatCategory = "insufficient_evidence";
  // A shop word in a look-alike account name, a link to a shop or replica wording: never capped for missing product words.
  let strong = false;
  if (names.some((n) => text.includes(n.toLowerCase()))) {
    score += 5;
    signals.push("brand name in the post or profile");
  }
  if ((raw.match(/[a-z][\u0300-\u036f]/gi)?.length ?? 0) >= 3 || /[\u{1D400}-\u{1D7FF}]/u.test(raw)) {
    score += 10;
    signals.push("name written in decorated characters (a way to slip past name filters)");
  }
  if (h && tokens.some((t) => h.includes(t))) {
    score += 25;
    category = "suspected_impersonation";
    signals.push(`account name @${handle} contains the brand name but is not the brand's own name`);
    if (/outlet|sale|shop|store|official|officieel|korting|deals|nl$|be$/.test(h.replace(tokens.find((t) => h.includes(t)) ?? "", ""))) {
      score += 10;
      strong = true;
      signals.push("account name adds a shop/sale/country word to the brand");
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
  const linked = linkedDomains(text).filter((d) => !isWithinDomains(d, [...brand.officialDomains, ...brand.authorizedDomains, ...PLATFORM_DOMAINS, ...KNOWN_RETAILERS]));
  if (linked.length) {
    score += 15;
    signals.push(`sends people to ${linked.join(", ")}`);
  }
  const photo = foundByPhoto(c);
  const named = names.some((n) => text.includes(n.toLowerCase()));
  if (photo) {
    score += named && !strong ? 5 : 15;
    signals.push(PHOTO_SIGNAL);
  }
  let cap = 70;
  if (!photo && !strong && !linked.length && offTopic(text, brand)) {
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
  const selling = SELLING_WORDS.test(rest) || brand.categoryTerms.some((t) => rest.includes(t.toLowerCase()));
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

export function assessListing(c: Candidate, brand: BrandProfile): Assessment {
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
  const names = [brand.name, ...brand.aliases].map((n) => n.toLowerCase());
  // Google's snippet can name the brand for a page whose listing is something else (hidden text, "related" blocks).
  const brandInTitle = names.some((n) => (c.title ?? "").toLowerCase().includes(n));
  const brandInSnippet = !brandInTitle && names.some((n) => (c.description ?? "").toLowerCase().includes(n));
  const photo = foundByPhoto(c);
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
  // Observed only: how the brand is offered says nothing on its own about authorization or authenticity.
  if (brandInTitle && wholesale.length) signals.push(`offered in bulk or as private label (${wholesale.slice(0, 3).join(", ")}): who supplies it is unknown`);
  // Resellers that name the brand normally use its official photos; the photo says most when the brand is not named.
  // On a cross-border wholesale marketplace the brand's own photo next to its name is a classic counterfeit pattern.
  if (photo) {
    score += !brandInTitle ? 15 : highRisk ? 10 : 0;
    signals.push(!brandInTitle ? PHOTO_SIGNAL : highRisk ? `${PHOTO_SIGNAL} on a cross-border marketplace` : `${PHOTO_SIGNAL} (normal for a listing that names the brand)`);
  }
  if (unrelatedWords) signals.push(OFF_TOPIC_SIGNAL);
  const authorizedSeller = c.seller && brand.authorizedDomains.some((a) => c.seller?.toLowerCase().includes(a.split(".")[0] ?? "\u0000"));
  if (authorizedSeller) return mk("potential_legitimate_reseller", 5, [...signals, "seller matches authorized list"], [], "None.");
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

/** HTTP answers that mean "not for you" rather than "not here". */
const BLOCKED_STATUS = new Set([401, 403, 429, 503]);

/** Domain assessment, plus whether the site is seen running Google ads (more reach, so more harm if it is fake). */
export function assessDomainCandidate(c: Candidate, brand: BrandProfile, now = Date.now()): Assessment {
  const a = assessDomain(c, brand, now);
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
    const q = c.provenance.find((p) => p.source.startsWith("dataforseo") || p.source.startsWith("serpapi"));
    signals.push(q?.source === "dataforseo_search_by_image" ? "found via Google image search for an official product photo" : q ? `found via search: ${q.query}` : "found via feed/manual input");
  }
  if (/outlet|sale|korting|uitverkoop|discount|clearance|deals|factory|official/.test(label)) {
    score += 10;
    signals.push(`commerce/discount word in domain (${label})`);
  }

  for (const h of c.clusterHints ?? []) {
    if (h.startsWith("brand_portfolio:")) {
      score -= 15;
      missing.push("brand confirmation that this domain is theirs");
    } else if (h.startsWith("campaign:")) score += 10;
    else if (h.startsWith("shop_kit:")) score += 15;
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
  if (!page || page.error || page.httpStatus >= 400 || c.retrieval !== "retrieved" || challenge) {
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
    if (brandInDomain && refused && !portfolio && !(kind === "typo" && longEstablished)) {
      blockedSignals.push("site refuses our scanner while the domain carries the brand name");
      score = Math.max(score + 10, 30);
    }
    return mk("insufficient_evidence", Math.min(score, 40), blockedSignals, missing, "Open in isolated browser / urlscan.io and capture screenshot.");
  }
  // A domain-sale page wins over shop markers: brokers have their own checkout ("Buy now", cart) for the domain itself.
  const atBroker = finalHost !== null && isWithinDomains(finalHost, DOMAIN_BROKERS);
  const forSaleTitle = FOR_SALE_TITLE.test(page.title ?? "");
  if (atBroker || (page.parkedSignals.length && (forSaleTitle || page.shopSignals.length === 0))) {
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
        Math.min(score, 25),
        [...signals, "Google image search result; could not check whether the page shows the official photo", "page does not name the brand"],
        ["whether the page shows the official photo"],
        "Operator: compare the page's images with the official photo.",
      );
    signals.push(`the official photo is on the page (difference ${check.bestDistance} of 64)`);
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
      [...signals, PHOTO_SIGNAL, "page does not name the brand", ...extra],
      [...missing, "side-by-side comparison with the official photo", "whether the brand licensed the photo"],
      "Operator: compare the photo with the official one. If it is the brand's photo, a copyright notice to the host or platform is possible.",
    );
  }
  if (page.brandMentions === 0) {
    return mk("unrelated_business", Math.min(score, 10), [...signals, "page does not mention the brand"], [], "Dismiss unless content changes.");
  }

  const young = !Number.isNaN(regAt) && now - regAt < 365 * DAY;
  const shopKit = (c.clusterHints ?? []).some((h) => h.startsWith("shop_kit:"));
  // Coupon/deal sites mention the brand a lot but sell nothing themselves. Kept (low score, own label), never dropped;
  // a young domain or a shared shop kit overrides this, so a fake shop with "kortingscode" in its title still surfaces.
  if (COUPON_TITLE.test(page.title ?? "") && !young && !shopKit) {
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
  if (offTopic(pageText, brand) && !photo && page.officialLinks === 0 && !sells) {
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
  if (photo) {
    score += 15;
    signals.push(PHOTO_SIGNAL);
  }
  const cheap = farBelowMarket(page.products);
  if (cheap.length >= 2 || (cheap.length === 1 && (page.products?.length ?? 0) <= 2)) {
    score += 15;
    const worst = Math.max(...cheap.map((p) => pctBelowReference(p) ?? 0));
    const ref = cheap.some((p) => p.official) ? "the brand's own or market price" : "the market price";
    signals.push(`${cheap.length} product(s) at least ${FAR_BELOW_PCT}% below ${ref} (up to ${worst}%)`);
  }
  missing.push("screenshot", "comparison against official prices/images", "payment/contact details review");

  const brandNamedDomain = matchesBrandToken(servingDomain, brand.domainTokens) !== null;
  if (page.shopSignals.length && titleHasBrand && (young || shopKit || (brandNamedDomain && page.discountSignals.length > 0))) {
    return mk("suspected_fake_webshop", Math.min(score, 100), signals, missing, "Operator review with screenshot; check imprint/KvK and payment methods.");
  }
  if (page.shopSignals.length && !young && !shopKit && (page.otherBrandsHint > 0 || !brandNamedDomain)) {
    // Long-established stores stay below the review-queue threshold (30); newer ones stay in it.
    const established = !Number.isNaN(regAt) && now - regAt >= 2 * 365 * DAY;
    return mk(
      "potential_legitimate_reseller",
      Math.min(score, established ? 25 : 35),
      [...signals, "multi-brand store markers"],
      established ? [...missing, "archive history (rules out an expired-domain takeover)"] : missing,
      "Check against authorized seller list.",
    );
  }
  if (titleHasBrand) {
    return mk("suspected_impersonation", Math.min(score, 80), signals, missing, "Operator review: does the site present itself as the brand?");
  }
  if (photo) return mk("suspected_copied_content", Math.min(score, 60), signals, [...missing, "whether the brand licensed the photo"], "Operator: compare the photo with the official one; check who runs the site.");
  return mk("insufficient_evidence", Math.min(score, 45), signals, missing, "Operator review.");
}

function mk(category: Assessment["category"], rawScore: number, signals: string[], missingEvidence: string[], nextStep: string): Assessment {
  return { category, score: Math.max(0, rawScore), signals, missingEvidence, nextStep };
}

// A "potential legitimate reseller" is not confirmed as authorized: it stays reviewable (unverified), never dismissed.
const DISMISSED: ThreatCategory[] = ["official", "authorized_or_brand_owned", "unrelated_business", "coupon_or_deal_site"];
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
  const readLivePage = c.retrieval === "retrieved" && !c.page?.error && !c.page?.challengeSignals?.length && !isWithinDomains(c.registrableDomain, PLATFORM_DOMAINS);
  return readLivePage && a.category.startsWith("suspected_") ? "active" : "unverified";
}

/** Assessment of a search-found page that this scan did not fetch (over the fetch cap): explicit, never silent. */
export function deferredAssessment(c: Candidate, reason: string): Assessment {
  return mk("insufficient_evidence", 0, [`not inspected: ${reason}`, ...(c.title ? [`search title: ${[...c.title].slice(0, 120).join("")}`] : [])], ["page content"], "None now: a later scan inspects it.");
}

