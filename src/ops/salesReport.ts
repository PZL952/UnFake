/**
 * Sales report for a prospect: what we found for their brand, shown so it convinces without overclaiming.
 * Only findings a human confirmed count as confirmed; watched findings are "reviewed, suspicious" and unreviewed
 * high-priority ones are "awaiting investigation". Observed facts (page, domain, screenshot) are kept apart from
 * the analyst's note; AI output is not used. Missing evidence is left out, never filled in.
 *
 * Each confirmed finding carries an evidence level: a confirmed observation, confirmed infringement or suspected
 * fraud (see reportLevel). An image-search match on its own is never more than an observation, and a takedown is
 * only recommended for infringement/fraud when the brand's authorisation is on file. How a finding was discovered
 * (search engines, image search, domain feeds) is never shown.
 *
 * Pure: no I/O. Images (screenshots, photos) are loaded and re-encoded by the caller and passed in as data URIs.
 */
import { type Candidate, isPhotoSource } from "../discovery/types";
import type { Json } from "../lib/database.types";
import { isPlatformUrl } from "../lib/platformLink";
import { defaultTemplate } from "./complaint";
import { inactiveForReport, type SiteCheck, type SiteStatus, siteCheckOf, unverified } from "./siteStatus";

export type Lang = "nl" | "en";

export interface SalesFindingRow {
  id: string;
  url: string;
  normalized_url?: string;
  registrable_domain: string;
  first_seen: string;
  last_seen?: string;
  category: string | null;
  score: number;
  facts: Json;
  assessment?: Json | null;
  review_note?: string | null;
  reviewed_at?: string | null;
  /** Analyst note written for the brand; replaces the internal review note in the report. */
  report_note?: string | null;
  /** External evidence sources the analyst attached: [{ label, url }]. */
  report_sources?: Json | null;
  /** Analyst's conclusion for the report; empty = derived conservatively (reportLevel). */
  report_conclusion?: string | null;
  /** Website availability at the last check (findings.site_check); separate from the assessment. */
  site_check?: Json | null;
}

/** Evidence level shown per finding: what we can stand behind, not what the rules scored. */
export type Level = "observation" | "infringement" | "fraud";
export const REPORT_CONCLUSIONS = ["observation", "infringement", "suspected_fraud"] as const;
export type ReportConclusion = (typeof REPORT_CONCLUSIONS)[number];
export interface ExternalSource {
  label: string;
  url?: string;
}

export type PlatformKind = "marketplace" | "social" | "search" | "webshop";
export type KindKey = "ad" | "photo" | "webshop" | "impersonation" | "copied" | "social" | "listing";

export interface SalesItem {
  id: string;
  url: string;
  /** Dedupe key: the domain for stand-alone sites, the URL for platform listings. */
  target: string;
  domain: string;
  platform: string;
  platformKind: PlatformKind;
  kind: KindKey;
  score: number;
  firstSeen: string;
  lastSeen: string;
  reviewedAt?: string;
  analystNote?: string;
  /** External evidence sources (analyst-attached). */
  externalSources: ExternalSource[];
  level: Level;
  price?: { amount: number; currency: string };
  /** Brand's own price for the matching product (from the brand's price list): the only price we compare with. */
  officialPrice?: { amount: number; name: string };
  /** Observed reasons, as keys into REASONS with an optional value. */
  reasons: { key: ReasonKey; v?: string }[];
  domainFacts: { registeredAt?: string; registrar?: string; hostCountry?: string; hostNetwork?: string };
  shop?: { kvk: boolean; vat: boolean; payments: string[]; returnPolicy: boolean; freeMail: boolean };
  /** Official product photo this finding was matched on, if any. Internal URL, never rendered. */
  officialPhotoUrl?: string;
  /** The image on the page/listing that matched the official photo, if known. Internal URL, never rendered. */
  detectedPhotoUrl?: string;
  /** Our own pixel comparison confirmed the photo is a copy (not only a search-engine match). */
  photoVerified: boolean;
  /** Listing/product image URLs to try for platform listings. Internal only: never rendered as a URL. */
  imageUrls: string[];
  /** Website availability at the last check (stand-alone websites only). Internal: shown to staff, not in the report body. */
  site?: SiteCheck;
}

export interface ReportScope {
  officialDomains: string[];
  /** Countries the scan actually searched (ISO2), see searchMarkets(). */
  countries: string[];
  lastScanAt?: string;
}

export interface SalesReport {
  brand: string;
  lang: Lang;
  scope: ReportScope;
  /** Distinct confirmed targets (human-confirmed threats). */
  confirmed: number;
  /** Reviewed and kept on watch: suspicious, not confirmed. */
  watch: number;
  /** Not yet reviewed, at review priority. */
  pending: number;
  /** Confirmed targets per evidence level. */
  levels: Record<Level, number>;
  /** A valid written authorisation from the brand is on file: only then do we recommend takedowns. */
  authorised: boolean;
  platforms: [string, number][];
  kinds: [KindKey, number][];
  featured: SalesItem[];
  others: SalesItem[];
  /**
   * Confirmed websites that were offline, parked, suspended or redirected elsewhere at the last check. Left out of
   * the active findings and counts; listed in their own section only when the operator asks for it.
   */
  historical: SalesItem[];
  /** Number of historical findings left out (also when they are not shown). */
  historicalCount: number;
  /** Active website findings whose availability could not be verified (never checked, unknown, blocked, inconclusive). */
  unverified: SalesItem[];
}

// ------------------------------------------------------------------ platforms and kinds

const PLATFORMS: [RegExp, string, PlatformKind][] = [
  [/^alibaba\.com$/, "Alibaba", "marketplace"],
  [/^aliexpress\.[a-z.]+$/, "AliExpress", "marketplace"],
  [/^amazon\.[a-z.]+$/, "Amazon", "marketplace"],
  [/^bol\.com$/, "bol", "marketplace"],
  [/^temu\.com$/, "Temu", "marketplace"],
  [/^dhgate\.com$/, "DHgate", "marketplace"],
  [/^ebay\.[a-z.]+$/, "eBay", "marketplace"],
  [/^marktplaats\.nl$/, "Marktplaats", "marketplace"],
  [/^2dehands\.be$/, "2dehands", "marketplace"],
  [/^vinted\.[a-z.]+$/, "Vinted", "marketplace"],
  [/^etsy\.com$/, "Etsy", "marketplace"],
  [/^wish\.com$/, "Wish", "marketplace"],
  [/^shein\.com$/, "Shein", "marketplace"],
  [/^joom\.com$/, "Joom", "marketplace"],
  [/^made-in-china\.com$/, "Made-in-China", "marketplace"],
  [/^lightinthebox\.com$/, "LightInTheBox", "marketplace"],
  [/^kaufland\.[a-z.]+$/, "Kaufland", "marketplace"],
  [/^cdiscount\.com$/, "Cdiscount", "marketplace"],
  [/^allegro\.pl$/, "Allegro", "marketplace"],
  [/^fruugo\.[a-z.]+$/, "Fruugo", "marketplace"],
  [/^instagram\.com$/, "Instagram", "social"],
  [/^facebook\.com$/, "Facebook", "social"],
  [/^tiktok\.com$/, "TikTok", "social"],
  [/^pinterest\.[a-z.]+$/, "Pinterest", "social"],
  [/^youtube\.com$/, "YouTube", "social"],
  [/^google\.[a-z.]+$/, "Google Shopping", "search"],
];

/**
 * Countries the scan actually searches. Mirrors the search locations in src/discovery/sources/search.ts (LOCATION):
 * a brand country without a search location is searched as NL there, so it is reported as NL here.
 */
const SEARCH_LOCATIONS = new Set(["NL", "BE", "DE", "FR", "GB"]);
export function searchedCountries(countries: string[]): string[] {
  return [...new Set((countries.length ? countries : ["NL"]).map((cc) => (SEARCH_LOCATIONS.has(cc.toUpperCase()) ? cc.toUpperCase() : "NL")))];
}

/** Platform name for a registrable domain. Any other domain is a stand-alone website. */
export function platformOf(domain: string): { name: string; kind: PlatformKind } {
  const d = domain.toLowerCase();
  for (const [re, name, kind] of PLATFORMS) if (re.test(d)) return { name, kind };
  return { name: "", kind: "webshop" };
}

// ------------------------------------------------------------------ text (NL / EN)

type ReasonKey =
  | "domainBrandOtherTld" | "domainTypo" | "domainContainsBrand" | "domainSaleWord" | "registeredRecently" | "tlsInvalid"
  | "brandMentions" | "brandInTitle" | "officialLinks" | "discountLanguage" | "officialPhoto" | "replica" | "listingTitle"
  | "accountName" | "accountSaleWord" | "advertiserLookalike" | "adSendsTo" | "sendsTo" | "decoratedName" | "noCompanyIds"
  | "freeMail" | "noReturns" | "photoVerified";

const T = {
  nl: {
    title: (b: string) => `Merkbeschermingsrapport ${b}`,
    confidential: "Vertrouwelijk",
    preparedFor: "Opgesteld voor",
    scanDate: "Datum",
    scope: "Onderzocht",
    official: "Officiële site",
    countries: "Scangebied",
    headline: (b: string, n: number) =>
      n === 1 ? `We vonden een plek waar ${b} wordt misbruikt.` : `We vonden ${n} plekken waar ${b} wordt nagemaakt of misbruikt.`,
    headlineSeen: (b: string, n: number) =>
      n === 1 ? `We vonden een plek waar ${b} of je productbeeld opduikt.` : `We vonden ${n} plekken waar ${b} of je productbeeld opduikt.`,
    headlineNone: (b: string) => `Onze eerste scan van ${b}: dit vonden we.`,
    intro: (where: string) =>
      `Iedere vondst hieronder is door een analist van Unfake gecontroleerd${where ? `, onder meer op ${where}` : ""}. Je ziet per vondst wat we zagen, hoe sterk het bewijs is en wat de vervolgstap is.`,
    statConfirmed: "Bevestigd door analist",
    statWatch: "Verdacht, onder toezicht",
    statPending: "Wacht nog op onderzoek",
    statConfirmedHelp: "Gecontroleerd door een analist: waarneming, inbreuk of vermoedelijke fraude.",
    statWatchHelp: "Beoordeeld en verdacht, maar nog niet genoeg bewijs.",
    statPendingHelp: "Automatisch gevonden, nog niet door een analist bekeken.",
    whereTitle: "Waar we het vonden",
    risksTitle: "Wat dit je bedrijf kost",
    risksIntro: "Je investeert in je product, je naam en je marketing. Partijen zonder toestemming liften daarop mee.",
    risks: [
      ["Omzetlekkage", "Klanten die jouw product zoeken, kopen bij een ander. Die omzet zie je nooit terug."],
      ["Merkreputatie", "Slechte namaak en niet-geleverde bestellingen worden aan jouw merk toegeschreven."],
      ["Klantbescherming", "Je klanten betalen aan oplichters en melden zich daarna bij jouw klantenservice."],
      ["Marketinginvestering", "Je advertenties en content trekken bezoekers die bij nepshops en kopieën uitkomen."],
    ] as [string, string][],
    findingsTitle: "De sterkste vondsten",
    findingsIntro: "Per vondst: wat we zagen, hoe we het beoordelen en wat de vervolgstap is.",
    levelLabel: { observation: "Bevestigde waarneming", infringement: "Bevestigde inbreuk", fraud: "Vermoedelijke fraude" } as Record<Level, string>,
    levelHelp: {
      observation: "Gezien en vastgelegd door een analist. Nog niet genoeg bewijs om van inbreuk te spreken.",
      infringement: "Een analist stelde vast dat je merk, beeld of content zonder toestemming wordt gebruikt.",
      fraud: "Sterke aanwijzingen voor oplichting. Of het fraude is, stellen platform, registrar of politie vast.",
    } as Record<Level, string>,
    checked: "gecontroleerd",
    url: "Adres",
    screenshot: "Screenshot van de pagina",
    captured: "vastgelegd",
    lastSeen: "Laatst gezien",
    firstSeen: "Gevonden",
    officialPhoto: "Jouw officiële productfoto",
    foundPhoto: "Foto in het aanbod",
    foundPhotoSite: "Foto op de website",
    photoSearchOnly: "Beeldovereenkomst gevonden, nog niet door ons vergeleken. Een beeldovereenkomst alleen is geen bewijs van inbreuk.",
    photoCompared: "Door ons vergeleken: dezelfde foto als jouw officiële productfoto.",
    whyTitle: "Waarom dit niet klopt",
    seenTitle: "Wat we zagen",
    analyst: "Oordeel analist",
    sourcesTitle: "Externe bronnen",
    factsTitle: "Feiten",
    registered: "Domein geregistreerd",
    registrar: "Registrar",
    hosting: "Hosting",
    companyIds: "KvK- of btw-nummer",
    found: "gevonden",
    notFound: "niet gevonden",
    payments: "Betaalmethoden",
    returns: "Retourbeleid",
    price: "Prijs in het aanbod",
    yourPrice: "Jouw prijs",
    impactTitle: "Mogelijke impact",
    actionTitle: "Aanbevolen actie",
    nextTitle: "Vervolgstap",
    afterAuth: (route: string) => `Na jouw machtiging en akkoord: ${route.charAt(0).toLowerCase()}${route.slice(1)}`,
    needMore: "Nog geen verwijderverzoek: het bewijs is daarvoor nog niet sterk genoeg. Eerst verzamelen we meer bewijs, zoals een productvergelijking of een testaankoop.",
    othersTitle: "Overige bevestigde vondsten",
    colLevel: "Beoordeling",
    colPlatform: "Platform",
    colKind: "Soort",
    colAddress: "Adres",
    colFound: "Gevonden",
    historicalTitle: "Eerder gezien, nu niet meer actief",
    historicalIntro:
      "Deze websites zijn eerder door een analist bevestigd, maar waren bij onze laatste controle niet meer actief. Ze tellen niet mee in de cijfers hierboven. Niet bereikbaar betekent niet dat ze definitief weg zijn: zulke sites komen vaak terug onder dezelfde of een nieuwe naam.",
    colStatus: "Bij laatste controle",
    colChecked: "Gecontroleerd",
    siteStatus: { offline: "Offline", parked: "Geparkeerd domein", suspended: "Opgeschort", redirected: "Doorgestuurd", live_webshop: "Actieve webshop", live_website: "Actieve website", blocked: "Niet te controleren", unknown: "Onbekend" } as Record<SiteStatus, string>,
    moreHidden: (n: number) => `En nog ${n} ${n === 1 ? "bevestigde vondst" : "bevestigde vondsten"}; de volledige lijst krijg je bij de start.`,
    pendingTitle: (n: number) => `${n} mogelijke ${n === 1 ? "dreiging wacht" : "dreigingen wachten"} nog op onderzoek`,
    pendingBody: (b: string) =>
      `Onze scan vond meer verdachte aanbiedingen, websites en accounts rond ${b}. Die zijn nog niet door een analist bekeken en tellen hierboven niet mee als bevestigd.`,
    serviceTitle: "Zo werkt Unfake",
    serviceIntro: "Een beheerde dienst: wij doen het werk, jij houdt de regie.",
    steps: [
      ["Ontdekken", "We bewaken continu webshops, marktplaatsen, social media en advertenties op misbruik van je merk."],
      ["Onderzoeken", "Een analist controleert elke vondst en legt het bewijs vast met screenshots en tijdstempels."],
      ["Akkoord", "Jij beslist. We dienen niets in zonder jouw machtiging en akkoord per zaak."],
      ["Handhaven", "We dienen het verwijderverzoek in bij het platform, de registrar, de hoster of de betaalprovider."],
      ["Monitoren", "We controleren of het weg blijft en melden nieuwe vondsten."],
    ] as [string, string][],
    noGuarantee: "Platforms beslissen zelf over verwijdering; wij zorgen voor een volledig en goed onderbouwd verzoek.",
    limitsTitle: "Reikwijdte van deze scan",
    limits: (where: string) =>
      `Deze scan bekeek openbaar vindbare pagina's${where ? `, gericht op ${where}` : ""}. Internationale marktplaatsen en buitenlandse websites tellen mee als ze daar te vinden zijn; andere landen zijn niet apart onderzocht. Besloten groepen, apps en pagina's achter een login vallen erbuiten. Elke vondst is een momentopname: pagina's veranderen of verdwijnen.`,
    ctaTitle: "Jij bouwde het merk. Wij beschermen het.",
    ctaBody: "Plan een gratis brand protection review van 15 minuten. We lopen de vondsten met je door en laten zien wat we als eerste offline halen.",
    ctaButton: "Plan je gratis review van 15 minuten",
    contact: "Contact",
    footer: (b: string) => `Vertrouwelijk, opgesteld voor ${b}.`,
    page: "Pagina",
    of: "van",
    kinds: {
      ad: "Advertentie", photo: "Gebruikt je productfoto", webshop: "Nepwebshop", impersonation: "Imitatie van je merk",
      copied: "Gekopieerde content", social: "Aanbod via social media", listing: "Namaakaanbod",
    } as Record<KindKey, string>,
    standalone: "Losse website",
    impact: {
      webshop: "Klanten denken bij jou te kopen, betalen en krijgen niets of namaak. De klacht komt bij jouw merk terecht.",
      listing: "Goedkopere kopieën trekken kopers weg van jouw winkel en verkopers, en drukken je prijs.",
      social: "Volgers die op je merk zoeken, komen bij een account terecht dat jouw naam gebruikt.",
      ad: "Er wordt betaald om jouw doelgroep met je eigen merk naar een andere partij te sturen.",
      photo: "Jouw productfoto's verkopen het product van een ander.",
      impersonation: "Het lijkt alsof het van jou komt. Dat kost vertrouwen en omzet.",
      copied: "Jouw teksten en beelden worden gebruikt om een ander geloofwaardig te maken.",
    } as Record<KindKey, string>,
    route: {
      amazon: "Inbreukmelding bij Amazon (Report Infringement).",
      bolcom: "Notice-and-takedown bij bol (inbreuk melden).",
      marktplaats: "Merkinbreuk melden bij Marktplaats / 2dehands.",
      alibaba: "Melding via het IP-portaal van Alibaba / AliExpress (IPP).",
      meta: "IP-melding bij Meta (Facebook / Instagram).",
      registrar: "Verwijderverzoek bij de registrar en de hoster, en een melding bij de betaalprovider.",
      platform: "Melding bij het platform volgens zijn intellectueel-eigendomsbeleid.",
    } as Record<string, string>,
    reasons: {
      domainBrandOtherTld: "De domeinnaam is je merknaam op een andere extensie.",
      domainTypo: "De domeinnaam is een tikfout-variant van je merk.",
      domainContainsBrand: "De domeinnaam bevat je merknaam.",
      domainSaleWord: (v?: string) => `De domeinnaam koppelt je merk aan een verkoopwoord${v ? ` (${v})` : ""}.`,
      registeredRecently: (v?: string) => `Het domein is pas ${v} dagen geleden geregistreerd.`,
      tlsInvalid: "Het beveiligingscertificaat van de site is ongeldig.",
      brandMentions: (v?: string) => `Je merk wordt ${v} keer genoemd op de pagina.`,
      brandInTitle: "Je merknaam staat in de titel van de pagina.",
      officialLinks: (v?: string) => `${v} links of afbeeldingen komen rechtstreeks van jouw officiële site.`,
      discountLanguage: (v?: string) => `De pagina schreeuwt korting${v ? ` (${v})` : ""}.`,
      officialPhoto: "Er staat een beeld dat lijkt op een van jouw officiële productfoto's.",
      photoVerified: "Een foto op deze pagina is een kopie van jouw officiële productfoto.",
      replica: "Het aanbod gebruikt woorden als replica of kopie.",
      listingTitle: "Je merknaam staat in de titel van het aanbod.",
      accountName: (v?: string) => `Het account${v ? ` @${v}` : ""} gebruikt je merknaam, maar is niet van jou.`,
      accountSaleWord: "De accountnaam combineert je merk met een verkoop- of landwoord.",
      advertiserLookalike: "De adverteerder lijkt op jouw merkpagina, maar is het niet.",
      adSendsTo: (v?: string) => `De advertentie stuurt naar ${v}, geen officiële of erkende verkoper.`,
      sendsTo: (v?: string) => `Stuurt bezoekers door naar ${v}.`,
      decoratedName: "De naam is in sierletters geschreven, een bekende manier om filters te omzeilen.",
      noCompanyIds: "Geen KvK- of btw-nummer te vinden, wat een Europese webwinkel wel moet tonen.",
      freeMail: "Contact loopt via een gratis e-mailadres in plaats van een bedrijfsadres.",
      noReturns: "Geen retourbeleid te vinden, terwijl dat in de EU verplicht is.",
    } as Record<ReasonKey, string | ((v?: string) => string)>,
    yes: "ja",
    no: "nee",
    days: "dagen geleden",
  },
  en: {
    title: (b: string) => `Brand protection report ${b}`,
    confidential: "Confidential",
    preparedFor: "Prepared for",
    scanDate: "Date",
    scope: "Scope",
    official: "Official site",
    countries: "Scan area",
    headline: (b: string, n: number) => (n === 1 ? `We found one place where ${b} is being misused.` : `We found ${n} places where ${b} is being copied or misused.`),
    headlineSeen: (b: string, n: number) => (n === 1 ? `We found one place where ${b} or your product imagery appears.` : `We found ${n} places where ${b} or your product imagery appears.`),
    headlineNone: (b: string) => `Our first scan of ${b}: here is what we found.`,
    intro: (where: string) =>
      `Every finding below was checked by an Unfake analyst${where ? `, including on ${where}` : ""}. For each one you see what we observed, how strong the evidence is and what the next step is.`,
    statConfirmed: "Confirmed by analyst",
    statWatch: "Suspicious, under watch",
    statPending: "Awaiting investigation",
    statConfirmedHelp: "Checked by an analyst: observation, infringement or suspected fraud.",
    statWatchHelp: "Reviewed and suspicious, not enough evidence yet.",
    statPendingHelp: "Found automatically, not yet reviewed by an analyst.",
    whereTitle: "Where we found it",
    risksTitle: "What this costs your business",
    risksIntro: "You invest in your product, your name and your marketing. Unauthorised third parties ride on that investment.",
    risks: [
      ["Revenue leakage", "Customers looking for your product buy from someone else. You never see that revenue."],
      ["Brand reputation", "Poor copies and undelivered orders are blamed on your brand."],
      ["Customer protection", "Your customers pay fraudsters and then contact your customer service."],
      ["Marketing investment", "Your ads and content attract visitors who end up at fake shops and copies."],
    ] as [string, string][],
    findingsTitle: "The strongest findings",
    findingsIntro: "For each finding: what we saw, how we assess it and what the next step is.",
    levelLabel: { observation: "Confirmed observation", infringement: "Confirmed infringement", fraud: "Suspected fraud" } as Record<Level, string>,
    levelHelp: {
      observation: "Seen and recorded by an analyst. Not yet enough evidence to call it infringement.",
      infringement: "An analyst established that your brand, images or content are used without permission.",
      fraud: "Strong indications of a scam. Whether it is fraud is for the platform, registrar or police to establish.",
    } as Record<Level, string>,
    checked: "checked",
    url: "Address",
    screenshot: "Screenshot of the page",
    captured: "captured",
    lastSeen: "Last seen",
    firstSeen: "Found",
    officialPhoto: "Your official product photo",
    foundPhoto: "Photo in the listing",
    foundPhotoSite: "Photo on the website",
    photoSearchOnly: "Image match found, not yet compared by us. An image match on its own is not evidence of infringement.",
    photoCompared: "Compared by us: the same photo as your official product photo.",
    whyTitle: "Why this is wrong",
    seenTitle: "What we saw",
    analyst: "Analyst's assessment",
    sourcesTitle: "External sources",
    factsTitle: "Facts",
    registered: "Domain registered",
    registrar: "Registrar",
    hosting: "Hosting",
    companyIds: "Company or VAT number",
    found: "found",
    notFound: "not found",
    payments: "Payment methods",
    returns: "Return policy",
    price: "Listed price",
    yourPrice: "Your price",
    impactTitle: "Potential impact",
    actionTitle: "Recommended action",
    nextTitle: "Next step",
    afterAuth: (route: string) => `Once you authorise and approve: ${route.charAt(0).toLowerCase()}${route.slice(1)}`,
    needMore: "No takedown request yet: the evidence is not strong enough for one. We first gather more evidence, such as a product comparison or a test purchase.",
    othersTitle: "Other confirmed findings",
    colLevel: "Assessment",
    colPlatform: "Platform",
    colKind: "Type",
    colAddress: "Address",
    colFound: "Found",
    historicalTitle: "Seen before, no longer active",
    historicalIntro:
      "An analyst confirmed these websites earlier, but they were no longer active at our last check. They are not counted in the figures above. Unreachable does not mean gone for good: such sites often return under the same or a new name.",
    colStatus: "At last check",
    colChecked: "Checked",
    siteStatus: { offline: "Offline", parked: "Parked domain", suspended: "Suspended", redirected: "Redirected", live_webshop: "Active web shop", live_website: "Active website", blocked: "Could not be checked", unknown: "Unknown" } as Record<SiteStatus, string>,
    moreHidden: (n: number) => `Plus ${n} more confirmed ${n === 1 ? "finding" : "findings"}; you receive the full list when we start.`,
    pendingTitle: (n: number) => `${n} possible ${n === 1 ? "threat is" : "threats are"} awaiting investigation`,
    pendingBody: (b: string) =>
      `Our scan found more suspicious listings, websites and accounts around ${b}. They have not been reviewed by an analyst yet and are not counted as confirmed above.`,
    serviceTitle: "How Unfake works",
    serviceIntro: "A managed service: we do the work, you stay in control.",
    steps: [
      ["Discover", "We continuously monitor web shops, marketplaces, social media and ads for misuse of your brand."],
      ["Investigate", "An analyst checks every finding and captures evidence with screenshots and timestamps."],
      ["Approve", "You decide. Nothing is submitted without your authorisation and your approval per case."],
      ["Enforce", "We file the takedown request with the platform, registrar, host or payment provider."],
      ["Monitor", "We check that it stays down and report new findings."],
    ] as [string, string][],
    noGuarantee: "Platforms decide on removal themselves; we make sure every request is complete and well documented.",
    limitsTitle: "Scope of this scan",
    limits: (where: string) =>
      `This scan covered publicly findable pages${where ? `, focused on ${where}` : ""}. International marketplaces and foreign websites are included when they can be found there; other countries were not searched separately. Closed groups, apps and pages behind a login are out of scope. Every finding is a snapshot: pages change or disappear.`,
    ctaTitle: "You built the brand. Let's protect it.",
    ctaBody: "Book a free 15-minute brand protection review. We walk you through the findings and show what we would take down first.",
    ctaButton: "Book your free 15-minute review",
    contact: "Contact",
    footer: (b: string) => `Confidential, prepared for ${b}.`,
    page: "Page",
    of: "of",
    kinds: {
      ad: "Advertisement", photo: "Uses your product photo", webshop: "Fake webshop", impersonation: "Brand impersonation",
      copied: "Copied content", social: "Social media offer", listing: "Counterfeit listing",
    } as Record<KindKey, string>,
    standalone: "Stand-alone website",
    impact: {
      webshop: "Customers think they are buying from you, pay, and receive nothing or a fake. The complaint lands with your brand.",
      listing: "Cheaper copies pull buyers away from your shop and resellers and push your price down.",
      social: "Followers searching for your brand end up at an account using your name.",
      ad: "Someone pays to send your audience elsewhere using your own brand.",
      photo: "Your product photos are selling someone else's product.",
      impersonation: "It looks like it comes from you. That costs trust and revenue.",
      copied: "Your texts and images are used to make someone else look credible.",
    } as Record<KindKey, string>,
    route: {
      amazon: "Infringement report to Amazon (Report Infringement).",
      bolcom: "Notice-and-takedown at bol.",
      marktplaats: "Trademark report to Marktplaats / 2dehands.",
      alibaba: "Report through the Alibaba / AliExpress IP portal (IPP).",
      meta: "IP report to Meta (Facebook / Instagram).",
      registrar: "Takedown request to the registrar and host, and a report to the payment provider.",
      platform: "Report to the platform under its intellectual property policy.",
    } as Record<string, string>,
    reasons: {
      domainBrandOtherTld: "The domain is your brand name on another extension.",
      domainTypo: "The domain is a typo variant of your brand.",
      domainContainsBrand: "The domain contains your brand name.",
      domainSaleWord: (v?: string) => `The domain links your brand to a sales word${v ? ` (${v})` : ""}.`,
      registeredRecently: (v?: string) => `The domain was registered only ${v} days ago.`,
      tlsInvalid: "The site's security certificate is invalid.",
      brandMentions: (v?: string) => `Your brand is mentioned ${v} times on the page.`,
      brandInTitle: "Your brand name is in the page title.",
      officialLinks: (v?: string) => `${v} links or images are taken directly from your official site.`,
      discountLanguage: (v?: string) => `The page pushes heavy discounts${v ? ` (${v})` : ""}.`,
      officialPhoto: "An image here resembles one of your official product photos.",
      photoVerified: "A photo on this page is a copy of your official product photo.",
      replica: "The offer uses words like replica or copy.",
      listingTitle: "Your brand name is in the listing title.",
      accountName: (v?: string) => `The account${v ? ` @${v}` : ""} uses your brand name but is not yours.`,
      accountSaleWord: "The account name combines your brand with a sales or country word.",
      advertiserLookalike: "The advertiser looks like your brand page but is not.",
      adSendsTo: (v?: string) => `The ad sends people to ${v}, not an official or known retailer.`,
      sendsTo: (v?: string) => `Sends visitors on to ${v}.`,
      decoratedName: "The name is written in decorated characters, a known way to slip past filters.",
      noCompanyIds: "No company or VAT number found, which an EU web shop must show.",
      freeMail: "Contact runs through a free e-mail address instead of a business address.",
      noReturns: "No return policy found, although one is required in the EU.",
    } as Record<ReasonKey, string | ((v?: string) => string)>,
    yes: "yes",
    no: "no",
    days: "days ago",
  },
};

// ------------------------------------------------------------------ model

/** Deterministic signals (English, from score.ts) mapped to report reasons. Unmapped signals are left out. */
const SIGNAL_MAP: [RegExp, ReasonKey][] = [
  [/^domain label equals brand name/, "domainBrandOtherTld"],
  [/typo-variant/, "domainTypo"],
  [/^domain contains brand name/, "domainContainsBrand"],
  [/^commerce\/discount word in domain \((.+)\)/, "domainSaleWord"],
  [/^registered (\d+) days ago/, "registeredRecently"],
  [/^TLS certificate invalid/, "tlsInvalid"],
  [/^brand mentioned (\d+)x on page/, "brandMentions"],
  [/^brand name in page title/, "brandInTitle"],
  [/^(\d+) links\/assets point to official domain/, "officialLinks"],
  [/^discount language: (.+)/, "discountLanguage"],
  [/official product photos \(verified/, "photoVerified"],
  [/official product photo/, "officialPhoto"],
  [/^the official photo is on the page/, "photoVerified"],
  // Image-search hit whose images could not be compared: a resemblance only (never evidence on its own).
  [/^found via [\w ]*image search; its images could not be checked/, "officialPhoto"],
  [/^replica\/copy wording/, "replica"],
  [/^brand name in listing title/, "listingTitle"],
  [/^account name @(\S+) contains the brand name/, "accountName"],
  [/^account name adds a shop\/sale\/country word/, "accountSaleWord"],
  [/^advertiser page name resembles the brand/, "advertiserLookalike"],
  [/^ad sends people to (.+?) \(not an official/, "adSendsTo"],
  [/^sends people to (.+)/, "sendsTo"],
  [/^name written in decorated characters/, "decoratedName"],
];

function reasonsFrom(signals: string[]): { key: ReasonKey; v?: string }[] {
  const out: { key: ReasonKey; v?: string }[] = [];
  for (const s of signals) {
    for (const [re, key] of SIGNAL_MAP) {
      const m = s.match(re);
      if (!m) continue;
      if (key === "registeredRecently" && Number(m[1]) > 365) break;
      if (!out.some((r) => r.key === key)) out.push({ key, v: m[1] });
      break;
    }
  }
  return out;
}

const httpUrl = (u: unknown): string | undefined => {
  if (typeof u !== "string") return undefined;
  try {
    const x = new URL(u);
    return x.protocol === "https:" || x.protocol === "http:" ? x.toString() : undefined;
  } catch {
    return undefined;
  }
};

/** Review notes written by a decision other than "confirm" are internal bookkeeping, never report text. */
const INTERNAL_NOTE = /^(Reclassified|Legitimate|Duplicate of|More evidence needed)\b/;

/** External sources from the stored JSON: label required, URL only when http(s). At most 5. */
export function externalSourcesOf(v: Json | null | undefined): ExternalSource[] {
  if (!Array.isArray(v)) return [];
  const out: ExternalSource[] = [];
  for (const x of v) {
    if (!x || typeof x !== "object" || Array.isArray(x)) continue;
    const label = typeof x.label === "string" ? x.label.trim().slice(0, 160) : "";
    const url = httpUrl(x.url);
    if (label || url) out.push({ label: label || shortUrl(url as string, 60), url });
  }
  return out.slice(0, 5);
}

/**
 * Parses the ops form field: one source per line, "label | https://url", "https://url" or just a label.
 * Returns the sources or a readable error.
 */
export function parseExternalSources(text: string): { sources: ExternalSource[] } | { error: string } {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length > 5) return { error: "at most 5 external sources" };
  const sources: ExternalSource[] = [];
  for (const line of lines) {
    const m = line.match(/^(.*?)\s*\|?\s*(https?:\/\/\S+)$/i);
    const rawUrl = m?.[2];
    const url = rawUrl ? httpUrl(rawUrl) : undefined;
    if (rawUrl && !url) return { error: `not a valid web address: ${rawUrl.slice(0, 80)}` };
    const label = (m ? (m[1] ?? "") : line).replace(/\|\s*$/, "").trim().slice(0, 160);
    if (!label && !url) continue;
    sources.push({ label: label || shortUrl(url as string, 60), ...(url ? { url } : {}) });
  }
  return { sources };
}

/**
 * Evidence level for the report. The analyst's conclusion wins, with one hard rule: a search-engine image match
 * with nothing else (no other observed reason, no own photo comparison, no analyst note or external source) is
 * never presented as infringement. Without a conclusion: suspected fake web shops are suspected fraud, findings with
 * observed reasons beyond the photo (or a note/source) are infringement, the rest are observations.
 */
export function reportLevel(i: {
  conclusion?: string | null;
  kind: KindKey;
  reasons: { key: ReasonKey }[];
  photoVerified: boolean;
  hasNote: boolean;
  sources: number;
}): Level {
  const beyondPhoto = i.reasons.some((r) => r.key !== "officialPhoto" && r.key !== "photoVerified");
  const support = beyondPhoto || i.hasNote || i.sources > 0;
  if (i.conclusion === "suspected_fraud") return "fraud";
  if (i.conclusion === "observation") return "observation";
  if (i.conclusion === "infringement") return support || i.photoVerified ? "infringement" : "observation";
  if (i.kind === "webshop") return "fraud";
  return support ? "infringement" : "observation";
}

export function salesItem(row: SalesFindingRow): SalesItem {
  const facts = (row.facts ?? {}) as Partial<Candidate>;
  const p = platformOf(row.registrable_domain);
  const isAd = !!facts.ad;
  const platform = isAd ? "Facebook / Instagram" : p.name;
  const platformKind: PlatformKind = isAd ? "social" : p.kind;
  const photoProv = (facts.provenance ?? []).find((x) => isPhotoSource(x.source));
  const kind: KindKey = isAd
    ? "ad"
    : row.category === "suspected_fake_webshop"
      ? "webshop"
      : row.category === "suspected_impersonation"
        ? platformKind === "social" ? "social" : "impersonation"
        : row.category === "suspected_copied_content"
          ? "copied"
          : photoProv && platformKind === "webshop"
            ? "photo"
            : platformKind === "social"
              ? "social"
              : platformKind === "webshop"
                ? "impersonation"
                : "listing";

  const products = facts.page?.products ?? [];
  const product = products.find((x) => x.mentionsBrand && x.price !== undefined) ?? products.find((x) => x.price !== undefined);
  let price: SalesItem["price"];
  if (facts.price !== undefined && facts.price > 0) price = { amount: facts.price, currency: facts.currency ?? "EUR" };
  else if (product?.price !== undefined && product.price > 0) price = { amount: product.price, currency: product.currency };
  // Only the brand's own list price is a reliable comparison; advertised "old prices" are not.
  const off = products.find((x) => x.official && x.price !== undefined && x.official.pctBelow > 0)?.official;
  const officialPrice = off && price && (price.currency || "EUR").toUpperCase() === "EUR" ? { amount: off.price, name: off.name } : undefined;

  const assessed = (row.assessment ?? facts.assessment) as { signals?: string[] } | null | undefined;
  const reasons = reasonsFrom(assessed?.signals ?? []);
  // Our own pixel comparison (photoCheck) is stronger than the search engine's match: say which one we have.
  const pc = facts.photoCheck;
  const photoVerified = !!pc?.matched || reasons.some((r) => r.key === "photoVerified");
  if (photoVerified) {
    const at = reasons.findIndex((r) => r.key === "officialPhoto");
    if (reasons.some((r) => r.key === "photoVerified")) {
      if (at >= 0) reasons.splice(at, 1);
    } else if (at >= 0) reasons.splice(at, 1, { key: "photoVerified" });
    else reasons.unshift({ key: "photoVerified" });
  }
  const sf = facts.page?.shopFacts;
  if (sf && platformKind === "webshop") {
    if (!sf.kvk.length && !sf.vat.length) reasons.push({ key: "noCompanyIds" });
    if (sf.freeMailContact) reasons.push({ key: "freeMail" });
    if (!sf.returnPolicy) reasons.push({ key: "noReturns" });
  }
  const d = facts.domain;
  const isWeb = platformKind === "webshop";
  const imageUrls = [facts.imageUrl, product?.image, ...products.filter((x) => x.mentionsBrand).map((x) => x.image)]
    .map(httpUrl)
    .filter((u): u is string => !!u);
  const reportNote = row.report_note?.trim();
  const reviewNote = row.review_note?.trim();
  const analystNote = reportNote || (reviewNote && !INTERNAL_NOTE.test(reviewNote) ? reviewNote : undefined);
  const externalSources = externalSourcesOf(row.report_sources);
  const officialPhotoUrl = httpUrl(pc?.matched ? pc.officialImage : undefined) ?? (photoProv ? httpUrl(photoProv.query) : undefined);
  const detectedPhotoUrl = httpUrl(pc?.matched ? pc.bestImage : undefined) ?? (photoProv ? httpUrl(facts.imageUrl) : undefined);
  return {
    id: row.id,
    url: row.url,
    target: isWeb ? row.registrable_domain : (row.normalized_url ?? row.url),
    domain: row.registrable_domain,
    platform,
    platformKind,
    kind,
    score: row.score,
    firstSeen: row.first_seen,
    lastSeen: row.last_seen ?? row.first_seen,
    reviewedAt: row.reviewed_at ?? undefined,
    analystNote,
    externalSources,
    level: reportLevel({ conclusion: row.report_conclusion, kind, reasons, photoVerified, hasNote: !!analystNote, sources: externalSources.length }),
    price,
    officialPrice,
    reasons,
    domainFacts: isWeb && d ? { registeredAt: d.registeredAt?.slice(0, 10), registrar: d.registrar, hostCountry: d.ipCountry, hostNetwork: d.ipNetwork } : {},
    shop: isWeb && sf ? { kvk: sf.kvk.length > 0, vat: sf.vat.length > 0, payments: sf.payments, returnPolicy: sf.returnPolicy, freeMail: sf.freeMailContact } : undefined,
    officialPhotoUrl,
    detectedPhotoUrl,
    photoVerified,
    imageUrls: [...new Set(imageUrls)].slice(0, 3),
    site: isWeb ? (siteCheckOf(row.site_check) ?? undefined) : undefined,
  };
}

const tally = <K extends string>(xs: K[]): [K, number][] => {
  const m = new Map<K, number>();
  for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
};

export interface BuildInput {
  brand: string;
  lang?: Lang;
  confirmed: SalesFindingRow[];
  watch?: number;
  pending?: number;
  scope?: Partial<ReportScope>;
  /** The brand has a valid written authorisation on file. */
  authorised?: boolean;
  /** Finding ids that have a screenshot: preferred for the detailed section. */
  withScreenshot?: Set<string>;
  maxFeatured?: number;
  maxOthers?: number;
  /** Add the historical (no longer active) websites as a separate section. Default: left out. */
  includeHistorical?: boolean;
}

/** Report model. Confirmed findings are deduplicated per target (a site's domain, or a listing's URL). */
export function buildSalesReport(i: BuildInput): SalesReport {
  const seen = new Set<string>();
  const items: SalesItem[] = [];
  const historical: SalesItem[] = [];
  for (const row of [...i.confirmed].sort((a, b) => b.score - a.score)) {
    const it = salesItem(row);
    if (seen.has(it.target)) continue;
    seen.add(it.target);
    // Offline, parked, suspended and unrelated redirects are not active threats now (and not takedown results).
    if (it.platformKind === "webshop" && inactiveForReport(it.site)) historical.push(it);
    else items.push(it);
  }
  const shots = i.withScreenshot ?? new Set<string>();
  // Strongest first: a screenshot, then infringement/fraud before observations, then more observed reasons, then
  // score; one per platform before repeats.
  const rank = (x: SalesItem) => (shots.has(x.id) ? 1000 : 0) + (x.level === "observation" ? 0 : 100) + x.reasons.length * 10 + x.score / 10;
  const ranked = [...items].sort((a, b) => rank(b) - rank(a));
  const maxF = Math.min(i.maxFeatured ?? 4, ranked.length);
  const featured: SalesItem[] = [];
  const perPlatform = new Map<string, number>();
  for (let round = 0; featured.length < maxF; round++) {
    for (const x of ranked) {
      if (featured.length >= maxF) break;
      const key = x.platform || x.domain;
      if (featured.includes(x) || (perPlatform.get(key) ?? 0) > round) continue;
      perPlatform.set(key, (perPlatform.get(key) ?? 0) + 1);
      featured.push(x);
    }
  }
  const lang = i.lang ?? "nl";
  return {
    brand: i.brand,
    lang,
    scope: { officialDomains: i.scope?.officialDomains ?? [], countries: i.scope?.countries ?? [], lastScanAt: i.scope?.lastScanAt },
    confirmed: items.length,
    watch: i.watch ?? 0,
    pending: i.pending ?? 0,
    levels: {
      infringement: items.filter((x) => x.level === "infringement").length,
      fraud: items.filter((x) => x.level === "fraud").length,
      observation: items.filter((x) => x.level === "observation").length,
    },
    authorised: !!i.authorised,
    platforms: tally(items.map((x) => x.platform || T[lang].standalone)),
    kinds: tally(items.map((x) => x.kind)),
    featured,
    others: ranked.filter((x) => !featured.includes(x)).slice(0, i.maxOthers ?? 12),
    historical: i.includeHistorical ? historical.slice(0, 20) : [],
    historicalCount: historical.length,
    unverified: items.filter((x) => x.platformKind === "webshop" && unverified(x.site)),
  };
}

// ------------------------------------------------------------------ rendering

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] as string);

const money = (p: { amount: number; currency: string }, lang: Lang) => {
  try {
    return new Intl.NumberFormat(lang === "nl" ? "nl-NL" : "en-GB", { style: "currency", currency: p.currency || "EUR" }).format(p.amount);
  } catch {
    return `${p.amount.toFixed(2)} ${p.currency}`;
  }
};
const dateL = (iso: string | Date | undefined, lang: Lang) =>
  iso ? new Date(iso).toLocaleDateString(lang === "nl" ? "nl-NL" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Amsterdam" }) : "";
const dateTimeL = (iso: string, lang: Lang) =>
  `${new Date(iso).toLocaleString(lang === "nl" ? "nl-NL" : "en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Amsterdam" })} CET`;

const listL = (xs: string[], lang: Lang) => {
  if (xs.length <= 1) return xs[0] ?? "";
  return `${xs.slice(0, -1).join(", ")} ${lang === "nl" ? "en" : "and"} ${xs[xs.length - 1]}`;
};

/** Country name for an ISO2 code in the report language ("NL" -> "Nederland" / "the Netherlands"). */
export const countryName = (cc: string, lang: Lang) => {
  try {
    return new Intl.DisplayNames([lang === "nl" ? "nl-NL" : "en-GB"], { type: "region" }).of(cc.toUpperCase()) ?? cc;
  } catch {
    return cc;
  }
};

/** URL without scheme and "www."; query strings dropped; very long URLs cut in the middle. */
export const shortUrl = (u: string, max = 110) => {
  try {
    const x = new URL(u);
    const t = `${x.hostname.replace(/^www\./, "")}${x.pathname === "/" ? "" : x.pathname}`;
    return t.length > max ? `${t.slice(0, max - 30)}…${t.slice(-28)}` : t;
  } catch {
    return u.slice(0, max);
  }
};

export interface ContactDetails {
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  bookingUrl?: string | null;
  website?: string | null;
  legalName?: string | null;
  kvk?: string | null;
}

export interface ReportImages {
  /** Page screenshot per finding id, with its capture time. */
  screenshots: Map<string, { uri: string; capturedAt?: string }>;
  /** Listing photo per finding id (platform listings only). */
  photos: Map<string, string>;
  /** Official product photo per finding id (image-search matches). */
  officialPhotos: Map<string, string>;
}

export interface RenderOptions {
  generatedAt: Date;
  contact?: ContactDetails;
  /** Show URLs (platform listings as links, other sites as plain text). Off = teaser without addresses. */
  showLinks?: boolean;
  /** Screen-only toolbar for staff (download links, warnings). Never part of the PDF or the downloaded file. */
  toolbar?: string;
  /** @font-face rules (data URIs) for Inter; without them the system font is used. */
  fontCss?: string;
}

const LOGO = `<span class="logo">unfake<i>.</i></span>`;

/** Self-contained HTML (inline CSS, images as data URIs). Screen layout is responsive; print layout is A4. */
export function renderSalesReport(r: SalesReport, img: ReportImages, o: RenderOptions): string {
  const t = T[r.lang];
  const L = r.lang;
  const reasonText = (x: { key: ReasonKey; v?: string }) => {
    const f = t.reasons[x.key];
    return typeof f === "function" ? f(x.v) : f;
  };
  const named = r.platforms.map(([p]) => p).filter((p) => p !== t.standalone).slice(0, 3);
  const sites = r.platforms.find(([p]) => p === t.standalone)?.[1] ?? 0;
  const where = listL([...named, ...(sites ? [L === "nl" ? (sites === 1 ? "een losse website" : `${sites} losse websites`) : sites === 1 ? "a stand-alone website" : `${sites} stand-alone websites`] : [])], L);
  const urlHtml = (u: string) =>
    isPlatformUrl(u) ? `<a class="url" href="${esc(u)}">${esc(shortUrl(u))}</a>` : `<span class="url">${esc(shortUrl(u))}</span>`;
  const label = (x: SalesItem) => (x.platform ? `${esc(x.platform)} · ${esc(t.kinds[x.kind])}` : esc(t.kinds[x.kind]));

  const finding = (x: SalesItem, n: number) => {
    const shot = img.screenshots.get(x.id);
    const photo = img.photos.get(x.id);
    const official = img.officialPhotos.get(x.id);
    const facts: [string, string][] = [];
    if (x.domainFacts.registeredAt) facts.push([t.registered, esc(dateL(x.domainFacts.registeredAt, L))]);
    if (x.domainFacts.registrar) facts.push([t.registrar, esc(x.domainFacts.registrar)]);
    if (x.domainFacts.hostCountry || x.domainFacts.hostNetwork) facts.push([t.hosting, esc([x.domainFacts.hostNetwork, x.domainFacts.hostCountry].filter(Boolean).join(", "))]);
    if (x.shop) {
      facts.push([t.companyIds, x.shop.kvk || x.shop.vat ? t.found : `<b class="neg">${t.notFound}</b>`]);
      if (x.shop.payments.length) facts.push([t.payments, esc(x.shop.payments.join(", "))]);
      facts.push([t.returns, x.shop.returnPolicy ? t.found : `<b class="neg">${t.notFound}</b>`]);
    }
    if (x.price) facts.push([t.price, esc(money(x.price, L))]);
    if (x.officialPrice) facts.push([t.yourPrice, esc(money({ amount: x.officialPrice.amount, currency: "EUR" }, L))]);
    facts.push([t.firstSeen, esc(dateL(x.firstSeen, L))]);
    if (x.lastSeen !== x.firstSeen) facts.push([t.lastSeen, esc(dateL(x.lastSeen, L))]);
    const route = t.route[x.platformKind === "webshop" ? "registrar" : defaultTemplate(x.url)] ?? t.route.platform ?? "";
    // A takedown is recommended only with enough evidence (not an observation) and the brand's authorisation.
    const enough = x.level !== "observation";
    const action = enough && r.authorised ? route : enough ? t.afterAuth(route) : t.needMore;
    const fig = (src: string, cap: string) => `<figure><img src="${src}" alt=""><figcaption>${esc(cap)}</figcaption></figure>`;
    const photoCap = x.platformKind === "webshop" ? t.foundPhotoSite : t.foundPhoto;
    // The official photo always stands next to what we saw: the detected photo and/or the page screenshot.
    const photoNote = official && photo ? `<p class="pnote">${esc(x.photoVerified ? t.photoCompared : t.photoSearchOnly)}</p>` : "";
    const shotFig = shot
      ? `<figure class="shot"><img src="${shot.uri}" alt="${esc(t.screenshot)}"><figcaption>${esc(t.screenshot)}${shot.capturedAt ? `, ${t.captured} ${esc(dateTimeL(shot.capturedAt, L))}` : ""}</figcaption></figure>`
      : "";
    const side = [official ? fig(official, t.officialPhoto) : "", photo ? fig(photo, photoCap) : ""].filter(Boolean);
    const visual = shot && side.length
      ? `<div class="compare"><div class="side">${side.join("")}${photoNote}</div>${shotFig}</div>`
      : shot
        ? shotFig
        : side.length
          ? `<div class="pair">${side.join("")}</div>${photoNote}`
          : "";
    const levelBadge = `<p class="badge ${x.level}">${esc(t.levelLabel[x.level])}${x.reviewedAt ? ` · ${esc(t.checked)} ${esc(dateL(x.reviewedAt, L))}` : ""}</p>`;
    const head = `<header class="fhead"><span class="num">${n}</span><div><h3>${label(x)}</h3>${levelBadge}</div></header>
${o.showLinks ? `<p class="addr"><span>${esc(t.url)}</span>${urlHtml(x.url)}</p>` : ""}`;
    const sources = x.externalSources.length
      ? `<h4>${esc(t.sourcesTitle)}</h4><ul class="src">${x.externalSources
          .map((y) => `<li>${esc(y.label)}${o.showLinks && y.url ? ` <span class="url">${esc(shortUrl(y.url, 70))}</span>` : ""}</li>`)
          .join("")}</ul>`
      : "";
    const cols = `<div class="cols">
<div>${x.reasons.length ? `<h4>${esc(x.level === "observation" ? t.seenTitle : t.whyTitle)}</h4><ul>${x.reasons.slice(0, 6).map((y) => `<li>${esc(reasonText(y))}</li>`).join("")}</ul>` : ""}
${x.analystNote ? `<h4>${esc(t.analyst)}</h4><p class="note">${esc(x.analystNote)}</p>` : ""}${sources}</div>
<div><h4>${esc(t.factsTitle)}</h4><dl>${facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join("")}</dl></div>
</div>`;
    // Print: the whole finding stays on one page when it fits (see .finding in the print CSS).
    return `<article class="finding">
<div class="keep">${head}${visual}</div>${cols}
<div class="cols act"><div><h4>${esc(t.impactTitle)}</h4><p>${esc(t.impact[x.kind])}</p></div><div><h4>${esc(enough && r.authorised ? t.actionTitle : t.nextTitle)}</h4><p>${esc(action)}</p></div></div>
</article>`;
  };

  const c = o.contact ?? {};
  const ctaHref = c.bookingUrl || (c.email ? `mailto:${c.email}?subject=${encodeURIComponent(`${L === "nl" ? "Brand protection review" : "Brand protection review"}: ${r.brand}`)}` : "");
  const contactLines = [
    c.name ? esc(c.name) : "",
    c.email ? `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : "",
    c.phone ? `<a href="tel:${esc(c.phone.replace(/[^+\d]/g, ""))}">${esc(c.phone)}</a>` : "",
    c.website ? `<a href="${esc(c.website)}">${esc(c.website.replace(/^https?:\/\//, "").replace(/\/$/, ""))}</a>` : "",
  ].filter(Boolean);
  const company = [c.legalName, c.kvk ? `KvK ${c.kvk}` : ""].filter(Boolean).join(" · ");
  const scopeArea = listL(r.scope.countries.map((cc) => countryName(cc, L)), L);
  const strong = r.levels.infringement + r.levels.fraud;
  const more = r.confirmed - r.featured.length - r.others.length;

  return `<!doctype html><html lang="${L}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(t.title(r.brand))} · Unfake</title>
<style>
${o.fontCss ?? ""}
:root{--ink:#0b0f0d;--fg:#18211c;--muted:#5f6b65;--line:#e3e9e5;--mint:#7ee2aa;--deep:#0d8a5d;--soft:#f4f8f6;--neg:#b42318}
*{box-sizing:border-box}html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;background:#eef2f0;color:var(--fg);font:15px/1.55 Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased}
.doc{max-width:860px;margin:24px auto;background:#fff;box-shadow:0 10px 40px rgba(11,15,13,.08)}
.sec{padding:36px 48px}
a{color:var(--deep)}
.logo{font-weight:800;font-size:22px;letter-spacing:-.02em}.logo i{color:var(--mint);font-style:normal}
.cover{background:var(--ink);color:#e8f1ec;padding:32px 48px 40px}
.cover .bar{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
.cover .logo{color:#fff}.conf{font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#9db1a7}
.eyebrow{margin:36px 0 10px;color:var(--mint);font-weight:600;font-size:13px;letter-spacing:.04em;text-transform:uppercase}
h1{margin:0;font-size:36px;line-height:1.12;letter-spacing:-.025em;color:#fff;font-weight:750}
.lead{margin:16px 0 0;color:#c6d4cd;font-size:16px;max-width:640px}
.meta{display:flex;flex-wrap:wrap;gap:10px 32px;margin:26px 0 0;font-size:13px;color:#fff}
.meta span{display:block;color:#8fa49a;font-size:12px}
.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}
.stat{border:1px solid var(--line);border-radius:12px;padding:16px 18px}
.stat b{display:block;font-size:32px;line-height:1.1;letter-spacing:-.02em;font-weight:750}
.stat strong{display:block;font-size:14px;margin-top:2px}.stat span{display:block;color:var(--muted);font-size:12.5px;margin-top:4px;line-height:1.4}
.stat.main{border-color:var(--ink);background:var(--ink);color:#fff}.stat.main b{color:var(--mint)}.stat.main span{color:#b7c7bf}
h2{font-size:21px;letter-spacing:-.015em;margin:0 0 6px;font-weight:720}
.sub{color:var(--muted);margin:0 0 18px;font-size:14px}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:18px}
.chip{border:1px solid var(--line);border-radius:999px;padding:5px 12px;font-size:13px;background:var(--soft)}.chip b{margin-left:6px}
.risks{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.risk{border-left:3px solid var(--mint);background:var(--soft);padding:12px 16px;border-radius:0 10px 10px 0}
.risk b{display:block;margin-bottom:2px}.risk p{margin:0;color:var(--muted);font-size:13.5px}
.finding{border-top:1px solid var(--line);padding-top:22px;margin-top:22px}
.finding:first-of-type{border-top:0;padding-top:0;margin-top:0}
.fhead{display:flex;gap:14px;align-items:flex-start}
.num{flex:none;width:30px;height:30px;border-radius:50%;background:var(--ink);color:var(--mint);font-weight:700;display:flex;align-items:center;justify-content:center;font-size:14px}
h3{margin:2px 0 0;font-size:17px;letter-spacing:-.01em}
.badge{margin:4px 0 0;display:inline-block;font-size:11.5px;font-weight:600;color:var(--neg);background:#fdecea;border-radius:999px;padding:2px 10px}
.badge.fraud{color:#8a4b00;background:#fff1db}.badge.observation{color:var(--fg);background:var(--soft);border:1px solid var(--line)}
.levels{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:18px 0 0}
.lvl{border:1px solid var(--line);border-radius:10px;padding:10px 12px;font-size:12px;color:var(--muted);line-height:1.4}
.lvl b{font-size:18px;color:var(--fg);margin-right:6px}.lvl strong{color:var(--fg);font-size:13px}.lvl span{display:block;margin-top:4px}
.lvl.infringement{border-left:3px solid var(--neg)}.lvl.fraud{border-left:3px solid #e0a040}.lvl.observation{border-left:3px solid var(--muted)}
.addr{margin:12px 0 0;font-size:13px;display:flex;gap:10px;align-items:baseline}
.addr>span:first-child{color:var(--muted);flex:none;font-size:12px;text-transform:uppercase;letter-spacing:.06em}
.url{font:12.5px/1.45 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;overflow-wrap:anywhere;word-break:break-all;color:var(--fg)}a.url{color:var(--deep)}
figure{margin:14px 0 0}
.shot img{display:block;width:100%;height:auto;max-height:520px;object-fit:cover;object-position:top;border:1px solid var(--line);border-radius:8px}
figcaption{font-size:11.5px;color:var(--muted);margin-top:6px}
.pair{display:flex;gap:14px;flex-wrap:wrap}.pair figure{flex:0 1 220px}
.pair img{display:block;width:100%;aspect-ratio:1/1;object-fit:contain;background:#fff;border:1px solid var(--line);border-radius:8px}
.compare{display:grid;grid-template-columns:280px 1fr;gap:16px;align-items:start}
.compare .side{display:grid;grid-template-columns:1fr 1fr;gap:10px;align-content:start}.compare .side .pnote{grid-column:1/-1}
.compare .side figure{margin-top:14px}.compare .side img{display:block;width:100%;aspect-ratio:1/1;object-fit:contain;background:#fff;border:1px solid var(--line);border-radius:8px}
.pnote{font-size:11.5px;color:var(--muted);margin:8px 0 0}
.cols ul.src{list-style:none;padding-left:0}.src .url{display:block;font-size:11.5px;color:var(--muted)}
.cols{display:grid;grid-template-columns:1.25fr 1fr;gap:24px;margin-top:16px}
.cols.act{grid-template-columns:1fr 1fr;background:var(--soft);border-radius:10px;padding:14px 16px;gap:20px;margin-top:14px}
h4{margin:0 0 6px;font-size:12px;letter-spacing:.07em;text-transform:uppercase;color:var(--muted);font-weight:650}
.cols ul{margin:0 0 12px;padding-left:18px;font-size:13.5px}.cols li{margin:3px 0}
.cols p{margin:0;font-size:13.5px}.note{border-left:3px solid var(--ink);padding-left:10px}.cols p.note{margin-bottom:12px}
dl{display:grid;grid-template-columns:auto 1fr;gap:4px 14px;margin:0;font-size:13px}dt{color:var(--muted)}dd{margin:0;overflow-wrap:anywhere}
.neg{color:var(--neg);font-weight:600}
table{width:100%;border-collapse:collapse;font-size:13px}th{text-align:left;font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);font-weight:650;padding:0 8px 8px 0;border-bottom:1px solid var(--line)}
td{padding:8px 8px 8px 0;border-bottom:1px solid var(--line);vertical-align:top}td.u{width:52%}
.more{color:var(--muted);font-size:13px;margin:10px 0 0}
.pending{display:flex;gap:18px;align-items:center;border:1px solid var(--line);border-radius:12px;padding:16px 20px;margin-top:22px}
.pending b{font-size:34px;line-height:1;font-weight:750;color:var(--ink)}.pending strong{display:block}.pending p{margin:2px 0 0;color:var(--muted);font-size:13.5px}
.steps{display:grid;grid-template-columns:repeat(5,1fr);gap:10px;counter-reset:s}
.step{border-top:3px solid var(--ink);padding-top:10px;font-size:13px;color:var(--muted)}
.step b{display:block;color:var(--fg);font-size:14px;margin-bottom:4px}.step b::before{counter-increment:s;content:counter(s) ". ";color:var(--deep)}
.fine{font-size:12.5px;color:var(--muted);margin:14px 0 0}
.cta{background:var(--ink);color:#e8f1ec;padding:40px 48px}
.cta h2{color:#fff;font-size:28px;letter-spacing:-.02em}.cta p{color:#c6d4cd;max-width:600px;margin:8px 0 0}
.btn{display:inline-block;margin-top:22px;background:var(--mint);color:var(--ink);font-weight:700;text-decoration:none;padding:13px 20px;border-radius:10px}
.contact{margin-top:22px;display:flex;flex-wrap:wrap;gap:6px 22px;font-size:14px}.contact a{color:var(--mint)}
.company{margin-top:16px;font-size:12px;color:#8fa49a}
.foot{padding:14px 48px;font-size:11.5px;color:var(--muted);display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
.toolbar{max-width:860px;margin:16px auto 0;display:flex;flex-wrap:wrap;gap:8px;align-items:center;font:14px/1.4 ui-sans-serif,system-ui,sans-serif}
.toolbar a{background:var(--ink);color:#fff;text-decoration:none;padding:9px 14px;border-radius:8px;font-weight:600}.toolbar a.alt{background:#fff;color:var(--ink);border:1px solid var(--line)}
.toolbar .warn{flex-basis:100%;background:#fff7e6;border:1px solid #f5d48a;border-radius:8px;padding:8px 12px;color:#7a4b00}
.pb{display:none}
@media screen and (max-width:720px){
.doc{margin:0}.sec,.cover,.cta{padding:24px 18px}.foot{padding:14px 18px}h1{font-size:27px}
.stats,.risks,.cols,.cols.act,.levels,.compare{grid-template-columns:1fr}.steps{grid-template-columns:1fr 1fr}
.addr{flex-direction:column;gap:2px}td.u{width:auto}
}
@media print{
@page{size:A4 portrait;margin:18mm 14mm 16mm}
body{background:#fff;font-size:10pt;line-height:1.45}
.toolbar{display:none}.doc{max-width:none;margin:0;box-shadow:none}
.sec{padding:4mm 0}.cover{padding:7mm 8mm 8mm;border-radius:3mm}.cta{padding:10mm 9mm;border-radius:3mm}.foot{display:none}
h1{font-size:22pt}.lead{font-size:10.5pt;margin-top:3.5mm}.eyebrow{margin-top:6mm}.meta{margin-top:5mm}
.stat span{font-size:8pt}.risk{padding:2.5mm 3.5mm}.risks{gap:2.5mm}.sub{margin-bottom:3.5mm}.stat b{font-size:22pt}h2{font-size:15pt}
.pb{display:block;break-before:page;height:0}
.finding{break-inside:avoid;page-break-inside:avoid}.keep{break-inside:avoid}
.shot{break-inside:avoid}.shot img{max-height:88mm}.pair img{max-height:52mm}
.compare{grid-template-columns:64mm 1fr;gap:5mm}.compare .shot img{max-height:54mm}.cols{margin-top:3.5mm}.cols.act{margin-top:3mm}.fhead+.addr,.addr{margin-top:2.5mm}.compare .side{gap:3mm}
.compare .side figure{margin-top:3.5mm}.levels{margin:4mm 0 0;gap:3mm}.lvl{padding:2mm 3mm;font-size:7.5pt}.lvl b{font-size:12pt}.lvl strong{font-size:8.5pt}.lvl span{margin-top:1mm}
.chips{margin-top:4mm}.stat{padding:3mm 4mm}.svc{break-inside:avoid}.cta{break-inside:avoid}
.cols.act,.risk,.stat,.step,.pending,.pair,.compare,.levels,tr,.cols>div{break-inside:avoid}
h2,h3,h4{break-after:avoid}
.steps{grid-template-columns:repeat(5,1fr)}
}
</style></head><body>
${o.toolbar ?? ""}
<div class="doc">
<section class="cover">
<div class="bar">${LOGO}<span class="conf">${esc(t.confidential)} · ${esc(dateL(o.generatedAt, L))}</span></div>
<p class="eyebrow">${esc(t.title(r.brand))}</p>
<h1>${esc(strong ? t.headline(r.brand, strong) : r.confirmed ? t.headlineSeen(r.brand, r.confirmed) : t.headlineNone(r.brand))}</h1>
<p class="lead">${esc(t.intro(r.confirmed ? where : ""))}</p>
<div class="meta">${[
    [t.preparedFor, r.brand],
    [t.scanDate, dateL(r.scope.lastScanAt ?? o.generatedAt, L)],
    ...(r.scope.officialDomains.length ? [[t.official, r.scope.officialDomains.slice(0, 2).join(", ")]] : []),
    ...(r.scope.countries.length ? [[t.countries, scopeArea]] : []),
  ].map(([k, v]) => `<div><span>${esc(k)}</span>${esc(v)}</div>`).join("")}</div>
</section>
<section class="sec">
<div class="stats">
<div class="stat main"><b>${r.confirmed}</b><strong>${esc(t.statConfirmed)}</strong><span>${esc(t.statConfirmedHelp)}</span></div>
<div class="stat"><b>${r.watch}</b><strong>${esc(t.statWatch)}</strong><span>${esc(t.statWatchHelp)}</span></div>
<div class="stat"><b>${r.pending}</b><strong>${esc(t.statPending)}</strong><span>${esc(t.statPendingHelp)}</span></div>
</div>
${r.platforms.length ? `<div class="chips">${r.platforms.map(([p, n]) => `<span class="chip">${esc(p)}<b>${n}</b></span>`).join("")}</div>` : ""}
${r.confirmed ? `<div class="levels">${(["infringement", "fraud", "observation"] as Level[])
    .map((k) => `<div class="lvl ${k}"><b>${r.levels[k]}</b><strong>${esc(t.levelLabel[k])}</strong><span>${esc(t.levelHelp[k])}</span></div>`)
    .join("")}</div>` : ""}
</section>
<section class="sec">
<h2>${esc(t.risksTitle)}</h2><p class="sub">${esc(t.risksIntro)}</p>
<div class="risks">${t.risks.map(([h, p]) => `<div class="risk"><b>${esc(h)}</b><p>${esc(p)}</p></div>`).join("")}</div>
</section>
${r.featured.length ? `<div class="pb"></div><section class="sec">
<h2>${esc(t.findingsTitle)}</h2><p class="sub">${esc(t.findingsIntro)}</p>
${r.featured.map((x, n) => finding(x, n + 1)).join("")}
</section>` : ""}
${r.others.length || r.pending ? `<section class="sec">
${r.others.length ? `<h2>${esc(t.othersTitle)}</h2><table><thead><tr><th>${esc(t.colPlatform)}</th><th>${esc(t.colKind)}</th><th>${esc(t.colLevel)}</th>${o.showLinks ? `<th>${esc(t.colAddress)}</th>` : ""}<th>${esc(t.colFound)}</th></tr></thead><tbody>
${r.others.map((x) => `<tr><td>${esc(x.platform || t.standalone)}</td><td>${esc(t.kinds[x.kind])}</td><td>${esc(t.levelLabel[x.level])}</td>${o.showLinks ? `<td class="u">${urlHtml(x.url)}</td>` : ""}<td>${esc(dateL(x.firstSeen, L))}</td></tr>`).join("")}
</tbody></table>${more > 0 ? `<p class="more">${esc(t.moreHidden(more))}</p>` : ""}` : ""}
${r.pending ? `<div class="pending"><b>${r.pending}</b><div><strong>${esc(t.pendingTitle(r.pending))}</strong><p>${esc(t.pendingBody(r.brand))}</p></div></div>` : ""}
</section>` : ""}
${r.historical.length ? `<section class="sec hist">
<h2>${esc(t.historicalTitle)}</h2><p class="sub">${esc(t.historicalIntro)}</p>
<table><thead><tr><th>${esc(t.colKind)}</th><th>${esc(t.colLevel)}</th>${o.showLinks ? `<th>${esc(t.colAddress)}</th>` : `<th>${esc(t.colPlatform)}</th>`}<th>${esc(t.colStatus)}</th><th>${esc(t.colFound)}</th></tr></thead><tbody>
${r.historical.map((x) => `<tr><td>${esc(t.kinds[x.kind])}</td><td>${esc(t.levelLabel[x.level])}</td>${o.showLinks ? `<td class="u">${urlHtml(x.url)}</td>` : `<td>${esc(x.platform || t.standalone)}</td>`}<td>${esc(x.site ? `${t.siteStatus[x.site.status]}, ${dateL(x.site.checkedAt, L)}` : "")}</td><td>${esc(dateL(x.firstSeen, L))}</td></tr>`).join("")}
</tbody></table>
</section>` : ""}
<section class="sec svc">
<h2>${esc(t.serviceTitle)}</h2><p class="sub">${esc(t.serviceIntro)}</p>
<div class="steps">${t.steps.map(([h, p]) => `<div class="step"><b>${esc(h)}</b>${esc(p)}</div>`).join("")}</div>
<p class="fine">${esc(t.noGuarantee)}</p>
<h4 style="margin-top:22px">${esc(t.limitsTitle)}</h4><p class="fine" style="margin-top:0">${esc(t.limits(scopeArea))}</p>
</section>
<section class="cta">
<h2>${esc(t.ctaTitle)}</h2><p>${esc(t.ctaBody)}</p>
${ctaHref ? `<a class="btn" href="${esc(ctaHref)}">${esc(t.ctaButton)}</a>` : ""}
${contactLines.length ? `<div class="contact">${contactLines.join("")}</div>` : ""}
${company ? `<p class="company">${esc(company)}</p>` : ""}
</section>
<div class="foot"><span>${LOGO.replace('class="logo"', 'class="logo" style="font-size:14px"')}</span><span>${esc(t.footer(r.brand))}</span></div>
</div>
</body></html>`;
}

/** Header/footer templates for the server-side PDF (Chromium): brand, confidentiality and page numbers. */
export function pdfHeaderFooter(brand: string, lang: Lang): { header: string; footer: string } {
  const t = T[lang];
  const base = "font-family:Inter,system-ui,sans-serif;font-size:7.5pt;color:#5f6b65;width:100%;padding:0 14mm;display:flex;justify-content:space-between;align-items:center";
  return {
    header: `<div style="${base}"><span style="font-weight:800;color:#0b0f0d;font-size:9pt">unfake<span style="color:#0d8a5d">.</span></span><span>${esc(t.title(brand))}</span></div>`,
    footer: `<div style="${base}"><span>${esc(t.footer(brand))}</span><span>${t.page} <span class="pageNumber"></span> ${t.of} <span class="totalPages"></span></span></div>`,
  };
}

/** Query options shared by the HTML and PDF routes: `?lang=en`, `?teaser=1` (no URLs), `?download=1`. */
export function reportParams(req: Request) {
  const sp = new URL(req.url).searchParams;
  return { sp, lang: (sp.get("lang") === "en" ? "en" : "nl") as Lang, links: !sp.has("teaser"), download: sp.has("download"), historical: sp.get("historical") === "1", recheckNow: sp.get("recheck") === "1" };
}
