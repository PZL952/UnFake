/**
 * Deterministic extraction of technical identifiers (tracking, consent, shop platform) and legal-page facts
 * from untrusted HTML and text. Pattern matching only: nothing is executed or passed to tools.
 * Privacy: no street addresses, postcodes, phone numbers or personal e-mail addresses are kept; only
 * countries, mail domains, company names (with a legal form) and register numbers that the site publishes.
 */
import { registrableDomain } from "./normalize";

export type IdentifierKind =
  | "ga4"
  | "ua"
  | "google_ads"
  | "gtm"
  | "meta_pixel"
  | "tiktok_pixel"
  | "shopify_shop"
  | "shopify_files"
  | "shopify_theme_id"
  | "cookiebot_id"
  | "onetrust_id"
  | "cookieyes_id"
  | "google_site_verification"
  | "facebook_domain_verification"
  | "cookie_domain"
  | "kvk"
  | "vat"
  | "legal_entity"
  | "legal_text"
  | "cert_fingerprint"
  | "platform"
  | "theme"
  | "nameserver"
  | "mail_host"
  | "ip"
  | "cert_san"
  | "email_domain";

export interface SiteIdentifier {
  kind: IdentifierKind;
  value: string;
  /** Where it was read: a page URL, "dns:<name>" or "tls:<host>". */
  source: string;
}

/**
 * Identifiers that belong to one account or operator. Two unrelated sites rarely share one, so a shared value is
 * a lead for a network (still not proof: agencies, copied templates and hotlinked files share them too).
 * The rest (platform, theme, name servers, IPs, ...) are shared by many unrelated sites and are context only.
 */
export const SPECIFIC_KINDS: ReadonlySet<IdentifierKind> = new Set<IdentifierKind>([
  "ga4", "ua", "google_ads", "gtm", "meta_pixel", "tiktok_pixel", "shopify_shop", "shopify_files", "shopify_theme_id",
  "cookiebot_id", "onetrust_id", "cookieyes_id", "google_site_verification", "facebook_domain_verification",
  "kvk", "vat", "legal_entity", "legal_text", "cert_fingerprint",
]);

export const IDENTIFIER_LABEL: Record<IdentifierKind, string> = {
  ga4: "Google Analytics 4 ID",
  ua: "Google Analytics (UA) ID",
  google_ads: "Google Ads tag",
  gtm: "Google Tag Manager ID",
  meta_pixel: "Meta Pixel ID",
  tiktok_pixel: "TikTok Pixel ID",
  shopify_shop: "Shopify store (myshopify.com)",
  shopify_files: "Shopify file store",
  shopify_theme_id: "Shopify theme install",
  cookiebot_id: "Cookiebot ID",
  onetrust_id: "OneTrust ID",
  cookieyes_id: "CookieYes ID",
  google_site_verification: "Google site verification",
  facebook_domain_verification: "Facebook domain verification",
  cookie_domain: "Cookie domain",
  kvk: "KvK number",
  vat: "VAT number",
  legal_entity: "Legal entity",
  legal_text: "Legal text fingerprint",
  cert_fingerprint: "TLS certificate",
  platform: "Shop platform",
  theme: "WordPress theme",
  nameserver: "Name server",
  mail_host: "Mail server",
  ip: "IP address",
  cert_san: "Domain on TLS certificate",
  email_domain: "Contact mail domain",
};

export type LegalType = "privacy" | "cookies" | "terms" | "imprint" | "returns";
export interface LegalLink {
  type: LegalType;
  url: string;
}

export interface LegalPage {
  type: LegalType;
  url: string;
  fetchedAt: string;
  status?: number;
  words: number;
  /** Bottom-k MinHash sketch of 5-word shingles of the normalized text (see sketch()). */
  sketch: number[];
  error?: string;
}

export interface CertFacts {
  issuer?: string;
  subject?: string;
  /** Registrable domains on the certificate (subjectAltName), max 20. */
  domains: string[];
  sanCount: number;
  validFrom?: string;
  validTo?: string;
  fingerprint256?: string;
  /** The chain verifies for this host name. */
  valid: boolean;
  checkedAt: string;
}

/** weak/medium/strong raise the investigation priority; exculpatory lowers it. None of them is proof. */
export type EvidenceStrength = "weak" | "medium" | "strong" | "exculpatory" | "info";

export interface AuthEvidence {
  kind: string;
  strength: EvidenceStrength;
  /** What was observed. */
  summary: string;
  /** Why it matters, and what it does not prove. */
  relevance: string;
  /** Pages or lookups the observation comes from. */
  sources: string[];
  observedAt: string;
  values?: string[];
  /** Other domains involved (official site, other suspects). */
  domains?: string[];
}

export interface AuthenticityFacts {
  version: number;
  analyzedAt: string;
  legalPages: LegalPage[];
  /** Company names with a legal form (B.V., GmbH, Ltd, ...) found on the site's own pages, normalized lowercase. */
  entities: string[];
  kvk: string[];
  vat: string[];
  emailDomains: string[];
  /** Countries named in an address/returns context or by a phone country code (ISO 3166-1 alpha-2). */
  countries: string[];
  /** Registrable domains named in the legal/contact text (own domain and common services excluded). */
  mentionedDomains: string[];
  /** All identifiers: from the page, its legal pages, DNS and the TLS certificate. */
  identifiers: SiteIdentifier[];
  cert?: CertFacts;
  evidence: AuthEvidence[];
}

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const PATTERNS: [IdentifierKind, RegExp][] = [
  ["ga4", /\b(G-[A-Z0-9]{8,12})\b/g],
  ["ua", /\b(UA-\d{4,10}-\d{1,4})\b/g],
  ["google_ads", /\b(AW-\d{9,11})\b/g],
  ["gtm", /\b(GTM-[A-Z0-9]{5,9})\b/g],
  ["meta_pixel", /fbq\(\s*['"]init['"]\s*,\s*['"](\d{12,17})['"]/g],
  ["meta_pixel", /facebook\.com\/tr\/?\?(?:[^"'\s<>]*?&(?:amp;)?)?id=(\d{12,17})/g],
  ["tiktok_pixel", /ttq\.load\(\s*['"]([A-Z0-9]{15,25})['"]/gi],
  ["tiktok_pixel", /analytics\.tiktok\.com\/i18n\/pixel\/events\.js\?sdkid=([A-Z0-9]{15,25})/gi],
  // The store's own handle only (Shopify apps load scripts from their own *.myshopify.com stores).
  ["shopify_shop", /Shopify\.shop\s*=\s*["']([a-z0-9][a-z0-9-]{1,60})\.myshopify\.com["']/gi],
  ["shopify_shop", /"myshopifyDomain"\s*:\s*"([a-z0-9][a-z0-9-]{1,60})\.myshopify\.com"/gi],
  ["shopify_files", /cdn\.shopify\.com\/s\/files\/1\/(\d{4}\/\d{4}\/\d{4})\//g],
  ["shopify_theme_id", /Shopify\.theme\s*=\s*\{[^}]{0,300}?"id"\s*:\s*(\d{6,15})/g],
  ["cookiebot_id", new RegExp(`data-cbid=["'](${UUID})["']`, "gi")],
  ["cookiebot_id", new RegExp(`consent\\.cookiebot\\.(?:com|eu)\\/(${UUID})\\/`, "gi")],
  ["onetrust_id", new RegExp(`data-domain-script=["'](${UUID})(?:-test)?["']`, "gi")],
  ["cookieyes_id", /cdn-cookieyes\.com\/client_data\/([0-9a-f]{20,40})\//gi],
  ["cookie_domain", /cookie_?domain["']?\s*[:=]\s*["']\.?([a-z0-9-]+(?:\.[a-z0-9-]+)+)["']/gi],
  ["theme", /\/wp-content\/themes\/([a-z0-9_-]{2,40})\//gi],
];
const META_IDS: [IdentifierKind, string, RegExp][] = [
  ["google_site_verification", "google-site-verification", /^[A-Za-z0-9_-]{20,60}$/],
  ["facebook_domain_verification", "facebook-domain-verification", /^[a-z0-9]{20,40}$/],
];

const PLATFORMS: [string, RegExp][] = [
  ["Shopify", /cdn\.shopify\.com|Shopify\.theme|\.myshopify\.com/i],
  ["WooCommerce", /woocommerce/i],
  ["WordPress", /\/wp-content\/|\/wp-includes\//i],
  ["Magento", /Magento_|mage\/cookies|\/static\/version\d+\//i],
  ["PrestaShop", /prestashop/i],
  ["Lightspeed", /webshopapp\.com|seoshop/i],
  ["Shopware", /shopware/i],
  ["CCV Shop", /ccvshop/i],
  ["Wix", /static\.wixstatic\.com|wix-bolt/i],
  ["Squarespace", /static1\.squarespace\.com/i],
  ["BigCommerce", /cdn\d*\.bigcommerce\.com/i],
  ["Shoplazza", /shoplazza/i],
  ["Shopline", /shopline/i],
  ["SHOPYY", /shopyy/i],
  ["Ueeshop", /ueeshop/i],
  ["Xshoppy", /xshoppy/i],
  ["Funpinpin", /funpinpin/i],
];
/** Shop builders run from China and mostly used for cross-border dropshipping. Legitimate, but rare for EU brands' resellers. */
export const CROSS_BORDER_PLATFORMS = ["Shoplazza", "Shopline", "SHOPYY", "Ueeshop", "Xshoppy", "Funpinpin"];

/** Script blocks, noscript blocks and tags (attributes): where tracking code lives. Visible text is left out. */
const codeOf = (html: string) =>
  [...html.matchAll(/<script\b[\s\S]*?<\/script>|<noscript\b[\s\S]*?<\/noscript>|<(?:meta|link|iframe|img|script)\b[^>]*>/gi)].map((m) => m[0]).join("\n");

function metaContent(html: string, name: string): string | undefined {
  return (
    html.match(new RegExp(`<meta[^>]+name=["']${name}["'][^>]*content=["']([^"']{1,200})["']`, "i"))?.[1] ??
    html.match(new RegExp(`<meta[^>]+content=["']([^"']{1,200})["'][^>]*name=["']${name}["']`, "i"))?.[1]
  );
}

const MAX_PER_KIND = 5;

function push(out: SiteIdentifier[], kind: IdentifierKind, value: string, source: string) {
  const v = value.trim();
  if (!v || out.some((i) => i.kind === kind && i.value === v) || out.filter((i) => i.kind === kind).length >= MAX_PER_KIND) return;
  out.push({ kind, value: v, source });
}

/** Technical identifiers in a page's HTML: analytics, tag manager, pixels, consent tools, shop platform ids, cookie domains. */
export function extractIdentifiers(html: string, finalUrl: string, cookieDomains: string[] = []): SiteIdentifier[] {
  const code = codeOf(html);
  const out: SiteIdentifier[] = [];
  for (const [kind, re] of PATTERNS) {
    for (const m of code.matchAll(re)) {
      let v = m[1] as string;
      if (kind === "shopify_shop" || kind === "cookie_domain" || kind === "theme") v = v.toLowerCase();
      if (kind === "cookie_domain" && !registrableDomain(v)) continue;
      push(out, kind, kind === "cookie_domain" ? (registrableDomain(v) as string) : v, finalUrl);
    }
  }
  for (const [kind, name, ok] of META_IDS) {
    const v = metaContent(html, name)?.trim();
    if (v && ok.test(v)) push(out, kind, v, finalUrl);
  }
  for (const d of cookieDomains) {
    const r = registrableDomain(d);
    if (r) push(out, "cookie_domain", r, `${finalUrl} (Set-Cookie)`);
  }
  for (const [name, re] of PLATFORMS) if (re.test(html)) push(out, "platform", name, finalUrl);
  // WordPress is implied by WooCommerce; keep the more specific one only.
  if (out.some((i) => i.value === "WooCommerce")) return out.filter((i) => !(i.kind === "platform" && i.value === "WordPress"));
  return out;
}

const LEGAL: [LegalType, RegExp][] = [
  ["cookies", /cookie/],
  ["privacy", /privacy|privacybeleid|privacyverklaring|datenschutz|confidentialit|protection-des-donnees|\bgdpr\b/],
  ["terms", /voorwaarden|terms|conditions|\bagb\b|\bcgv\b|\btos\b/],
  ["returns", /retour|return|refund|herroeping|widerruf|terugbetal|ruilen/],
  ["imprint", /impressum|imprint|colofon|bedrijfsgegevens|legal-notice|mentions-legales|over-ons|over ons|about|wie-zijn-wij|contact/],
];

const PREFERRED: Record<LegalType, RegExp> = {
  privacy: /privacy-?(statement|policy|verklaring|beleid)|privacybeleid|privacyverklaring|datenschutz/,
  cookies: /cookie-?(policy|beleid|verklaring|statement)|cookiebeleid|cookieverklaring/,
  terms: /algemene|terms-of|terms-and|general|\bagb\b|\bcgv\b/,
  returns: /retour|refund|return-policy|herroeping/,
  imprint: /impressum|imprint|colofon|bedrijfsgegevens|legal-notice|mentions-legales/,
};

/** Shopify serves its generated policy pages at fixed paths on every store. */
const SHOPIFY_POLICIES: [LegalType, string][] = [
  ["privacy", "/policies/privacy-policy"],
  ["terms", "/policies/terms-of-service"],
  ["returns", "/policies/refund-policy"],
];

/** Same-site links to legal pages, one per type (first link wins). */
export function legalLinks(html: string, finalUrl: string): LegalLink[] {
  let base: URL;
  try {
    base = new URL(finalUrl);
  } catch {
    return [];
  }
  const site = base.hostname.replace(/^www\./, "");
  const found = new Map<LegalType, string>();
  const preferred = new Set<LegalType>();
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]{0,200}?)<\/a>/gi)) {
    let u: URL;
    try {
      u = new URL(m[1] as string, base);
    } catch {
      continue;
    }
    if ((u.protocol !== "https:" && u.protocol !== "http:") || u.hostname.replace(/^www\./, "") !== site || u.pathname === "/") continue;
    const hay = `${decodeURIComponent(u.pathname).toLowerCase()} ${(m[2] ?? "").replace(/<[^>]+>/g, " ").toLowerCase()}`;
    const type = LEGAL.find(([, re]) => re.test(hay))?.[0];
    if (!type || preferred.has(type)) continue;
    // The general terms, not promotion terms; the privacy statement, not a privacy settings link.
    const best = PREFERRED[type].test(hay);
    if (!found.has(type) || best) found.set(type, u.toString());
    if (best) preferred.add(type);
  }
  if (/cdn\.shopify\.com|Shopify\.theme/i.test(html))
    for (const [type, path] of SHOPIFY_POLICIES) if (!found.has(type)) found.set(type, new URL(path, base).toString());
  return [...found.entries()].map(([type, url]) => ({ type, url }));
}

// ---------------------------------------------------------------- legal text facts

const LEGAL_FORM = String.raw`B\.V\.|BV|N\.V\.|GmbH|Ltd\.?|Limited|LLC|Inc\.|S\.L\.|S\.A\.S\.?|SAS|SARL|S\.R\.L\.|SRL|BVBA|VOF|V\.O\.F\.|Co\., ?Ltd\.?|Sp\. z o\.o\.|UG|ApS`;
const ENTITY = new RegExp(String.raw`((?:[\p{Lu}0-9][\p{L}0-9&'.-]*[ ]){0,4}[\p{Lu}0-9][\p{L}0-9&'.-]*),?[ ](${LEGAL_FORM})(?![\p{L}])`, "gu");
const LEADING_WORDS = /^(?:(?:de|het|the|door|by|van|bij|en|and|of|via|copyright|alle|all|is|een|a|an|der|die|das|le|la|les|deze|this|website|webshop|winkel|shop|©)\s+)+/i;
/** Companies that appear in many privacy policies as processors or payment providers. */
const SERVICE_ENTITIES =
  /\b(google|alphabet|shopify|meta|facebook|instagram|paypal|stripe|klarna|mollie|adyen|microsoft|amazon|apple|tiktok|bytedance|pinterest|hotjar|mailchimp|klaviyo|postnl|dhl|ups|dpd|gls|sendcloud|cloudflare|trustpilot|kiyoh|buckaroo|multisafepay|pay\.nl|bol\.com|automattic|wordpress|cybot|cookiebot|onetrust|usercentrics|salesforce|hubspot|zendesk|intercom|twitter|linkedin|snap|youtube|vimeo|criteo|bing|yandex|alibaba|aliexpress|visa|mastercard|american express|ing|rabobank|abn amro|knab|bunq|wix|squarespace|lightspeed|woocommerce|tradetracker|awin|webwinkelkeur|thuiswinkel|gorgias|trustedshops|trusted shops|sendinblue|brevo|yotpo|judge\.me|loox|okendo|rebuy|recharge)\b/i;

/** Company names with a legal form, normalized: "Fixture Toys B.V." -> "fixture toys bv". Service providers excluded. */
export function legalEntities(text: string): string[] {
  const counts = new Map<string, number>();
  for (const m of text.matchAll(ENTITY)) {
    const name = (m[1] as string).replace(LEADING_WORDS, "").trim();
    if (name.length < 2 || SERVICE_ENTITIES.test(name)) continue;
    const form = (m[2] as string).replace(/[.,\s]/g, "").toLowerCase();
    const key = `${name.toLowerCase().replace(/[^\p{L}0-9&]+/gu, " ").trim()} ${form}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k]) => k);
}

const COUNTRY_WORDS: [string, RegExp][] = [
  ["NL", /\b(nederland|netherlands|the netherlands|niederlande|pays-bas)\b/i],
  ["BE", /\b(belgi[eë]|belgium|belgique|belgien)\b/i],
  ["DE", /\b(duitsland|germany|deutschland|allemagne)\b/i],
  ["FR", /\b(frankrijk|france|frankreich)\b/i],
  ["GB", /\b(united kingdom|engeland|verenigd koninkrijk|great britain)\b/i],
  ["US", /\b(united states|usa|verenigde staten)\b/i],
  ["CN", /\b(china|chine|shenzhen|guangzhou|guangdong|yiwu|hangzhou|zhejiang|fujian|dongguan|shanghai|beijing)\b|中国/i],
  ["HK", /\b(hong ?kong|kowloon)\b/i],
  ["SG", /\bsingapore\b/i],
  ["TR", /\b(turkije|turkey|türkiye|istanbul)\b/i],
];
const ADDRESS_CONTEXT = /\b(adres|address|retour(?:adres)?|return(?:s)?|magazijn|warehouse|vestiging|gevestigd|located|registered office|statutair|anschrift|adresse|contact)\b/gi;
const PHONE_CC: [string, RegExp][] = [
  ["CN", /(?:\+|\b00)86[\s-]?\d/],
  ["HK", /(?:\+|\b00)852[\s-]?\d/],
  ["NL", /(?:\+|\b00)31[\s-]?\(?0?\)?\d/],
  ["BE", /(?:\+|\b00)32[\s-]?\d/],
];

/** Countries named near address/returns wording, or by a phone country code. Only the country is kept. */
export function addressCountries(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(ADDRESS_CONTEXT)) {
    const window = text.slice(m.index ?? 0, (m.index ?? 0) + 250);
    for (const [cc, re] of COUNTRY_WORDS) if (re.test(window)) out.add(cc);
  }
  for (const [cc, re] of PHONE_CC) if (re.test(text)) out.add(cc);
  return [...out];
}

/** Domains that legal pages name for other reasons (processors, authorities, platforms). */
const SERVICE_DOMAINS =
  /^(google\.\w+|facebook\.com|instagram\.com|tiktok\.com|youtube\.com|shopify\.com|myshopify\.com|paypal\.\w+|klarna\.\w+|mollie\.com|stripe\.com|adyen\.com|apple\.com|microsoft\.com|europa\.eu|autoriteitpersoonsgegevens\.nl|consuwijzer\.nl|acm\.nl|kvk\.nl|thuiswinkel\.org|cookiebot\.com|onetrust\.com|cookieyes\.com|wordpress\.(org|com)|woocommerce\.com|w3\.org|schema\.org|allaboutcookies\.org|aboutcookies\.org|youronlinechoices\.\w+|policies\.google\.com|hotjar\.com|klaviyo\.com|mailchimp\.com|trustpilot\.com|kiyoh\.com|webwinkelkeur\.nl|postnl\.nl|dhl\.\w+|dpd\.\w+|ups\.com|sendcloud\.\w+|cloudflare\.com|pinterest\.com|twitter\.com|x\.com|linkedin\.com|gmail\.com|outlook\.com|hotmail\.com)$/;

/** Registrable domains written in a text (also those of e-mail addresses), except the site's own and common services. */
export function mentionedDomains(text: string, ownDomain: string): string[] {
  const out = new Set<string>();
  for (const m of text.toLowerCase().matchAll(/(?<![\w-])((?:[a-z0-9-]{1,63}\.)+[a-z]{2,12})(?![\w-])/g)) {
    const host = m[1] as string;
    // Product codes like "6080.pink" are not domains: the name needs a letter.
    if (!/[a-z]/.test(host.split(".").slice(-2, -1)[0] ?? "")) continue;
    if (/\.(png|jpe?g|gif|webp|svg|js|css|php|html?|pdf|json|xml)$/.test(host)) continue;
    const d = registrableDomain(host);
    if (!d || d === ownDomain || SERVICE_DOMAINS.test(d)) continue;
    out.add(d);
    if (out.size >= 15) break;
  }
  return [...out];
}

// ---------------------------------------------------------------- legal text similarity

/** Lowercase words; e-mails, domains, numbers and the given names replaced by placeholders, so a copy with another shop name still matches. */
export function normalizeLegal(text: string, names: string[] = []): string[] {
  let t = ` ${text.toLowerCase()} `;
  t = t.replace(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/g, " _mail_ ");
  t = t.replace(/https?:\/\/\S+/g, " _url_ ").replace(/(?<![\w-])(?:[a-z0-9-]+\.)+[a-z]{2,12}(?![\w-])/g, " _domain_ ");
  for (const n of names.map((x) => x.toLowerCase().trim()).filter((x) => x.length >= 3).sort((a, b) => b.length - a.length)) t = t.split(n).join(" _name_ ");
  t = t.replace(/\d+/g, "0");
  return t.split(/[^\p{L}0_]+/u).filter(Boolean);
}

function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export const SKETCH_K = 64;
const SHINGLE = 5;

/** Bottom-k MinHash sketch of 5-word shingles: the k smallest shingle hashes. Small enough to store per page. */
export function sketch(words: string[], k = SKETCH_K): number[] {
  const set = new Set<number>();
  for (let i = 0; i + SHINGLE <= words.length; i++) set.add(fnv1a(words.slice(i, i + SHINGLE).join(" ")));
  return [...set].sort((a, b) => a - b).slice(0, k);
}

/** Estimated Jaccard similarity of two documents from their bottom-k sketches (0..1). Short texts (< 20 shingles) give 0. */
export function sketchSimilarity(a: number[], b: number[], k = SKETCH_K): number {
  if (a.length < 20 || b.length < 20) return 0;
  const A = new Set(a);
  const B = new Set(b);
  const union = [...new Set([...a, ...b])].sort((x, y) => x - y).slice(0, k);
  const both = union.filter((h) => A.has(h) && B.has(h)).length;
  return both / union.length;
}

/** The 8 smallest values of a sketch, stored as searchable identifiers: near-identical texts share most of them. */
export const legalTextKeys = (s: number[]) => s.slice(0, 8).map((h) => h.toString(16).padStart(8, "0"));
