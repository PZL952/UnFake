/**
 * Plans, prices and limits: the founder edits these. Prices are per month in EUR, excluding VAT.
 * The Dutch feature lists are the commitments as published; the English lists must say the same thing.
 * Keep claims factual: no customer logos, testimonials or results until they are real.
 */
export const PLANS = [
  {
    id: "protect",
    name: "Protect",
    priceEur: 399,
    nl: {
      summary: "Voor één merk dat nep-webshops en misbruik van de merknaam wil stoppen.",
      brands: "1 merk",
      frequency: "Wekelijkse scan",
      features: [
        "1 merk: Google in Nederland en België, marketplaces, social media en domeinen wereldwijd",
        "Wekelijkse scan op nep-webshops, lookalike-domeinen en nieuwe registraties",
        "Zoekresultaten en marketplace-listings (o.a. bol en Amazon)",
        "Beoordeling door een mens, niet alleen een algoritme",
        "Verwijderverzoeken bij hostingpartij, registrar en platform, na jouw akkoord",
        "Klantportaal en maandrapport",
      ],
    },
    en: {
      summary: "For one brand that wants to stop fake web shops and misuse of its name.",
      brands: "1 brand",
      frequency: "Weekly scan",
      features: [
        "1 brand: Google in the Netherlands and Belgium, plus marketplaces, social media and domains worldwide",
        "Weekly scan for fake web shops, lookalike domains and new registrations",
        "Search results and marketplace listings (including bol and Amazon)",
        "Reviewed by a person, not just an algorithm",
        "Takedown requests via host, registrar and platform, after your approval",
        "Customer portal and monthly report",
      ],
    },
  },
  {
    id: "growth",
    name: "Growth",
    priceEur: 799,
    nl: {
      summary: "Voor merken met meer producten, meer kanalen of meerdere merken.",
      brands: "Tot 3 merken",
      frequency: "Dagelijkse monitoring",
      features: [
        "Tot 3 merken",
        "Dagelijkse monitoring",
        "Alles uit Protect",
        "Meer zoekopdrachten per product en per land",
        "Voorrang bij verwijderverzoeken",
        "Kwartaalgesprek over trends en nieuwe risico's",
      ],
    },
    en: {
      summary: "For brands with more products, more channels or several brands.",
      brands: "Up to 3 brands",
      frequency: "Daily monitoring",
      features: [
        "Up to 3 brands",
        "Daily monitoring",
        "Everything in Protect",
        "More searches per product and per country",
        "Priority handling of takedown requests",
        "Quarterly review of trends and new risks",
      ],
    },
  },
] as const;

/**
 * Larger organisations: no list price. Only promise what is offered today; details are agreed per customer.
 */
export const ENTERPRISE = {
  id: "enterprise",
  name: "Enterprise",
  nl: {
    summary: "Voor grotere organisaties, meerdere merken of meer landen.",
    brands: "Meer dan 3 merken",
    frequency: "Frequentie op maat",
    features: [
      "Meer dan 3 merken of extra landen",
      "Monitoring en rapportage op maat",
      "Vaste contactpersoon voor jouw team",
      "Afspraken over werkwijze en machtigingen per merk",
    ],
  },
  en: {
    summary: "For larger organisations, several brands or more countries.",
    brands: "More than 3 brands",
    frequency: "Frequency by agreement",
    features: [
      "More than 3 brands or additional countries",
      "Tailored monitoring and reporting",
      "A dedicated contact for your team",
      "Working arrangements and authorisations agreed per brand",
    ],
  },
} as const;

/** Company details shown in the footer and privacy statement. Unset values are left out, never invented. */
export const COMPANY = {
  name: "Unfake",
  legalName: process.env.NEXT_PUBLIC_COMPANY_LEGAL_NAME || null,
  kvk: process.env.NEXT_PUBLIC_COMPANY_KVK || null,
  email: process.env.NEXT_PUBLIC_CONTACT_EMAIL || null,
  /** Sales contact shown in prospect reports. */
  contactName: process.env.NEXT_PUBLIC_CONTACT_NAME || null,
  phone: process.env.NEXT_PUBLIC_CONTACT_PHONE || null,
  /** Meeting booking page (Calendly, Cal.com, …) for the free review call. */
  bookingUrl: process.env.NEXT_PUBLIC_BOOKING_URL || null,
  /** Public website, only once the real domain is set (never the temporary deployment URL). */
  website: process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") || null,
};
