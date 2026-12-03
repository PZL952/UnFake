/**
 * Public-site content that the founder edits: plans, prices and company details.
 * Prices are per month, excluding VAT. Keep claims factual: no customer logos, testimonials or results
 * until they are real.
 */
export const PLANS = [
  {
    id: "protect",
    name: "Protect",
    priceEur: 399,
    summary: "Voor één merk dat nep-webshops en misbruik van de merknaam wil stoppen.",
    features: [
      "1 merk: Google in Nederland en België, marketplaces, social media en domeinen wereldwijd",
      "Wekelijkse scan op nep-webshops, lookalike-domeinen en nieuwe registraties",
      "Zoekresultaten en marketplace-listings (o.a. bol en Amazon)",
      "Beoordeling door een mens, niet alleen een algoritme",
      "Takedowns via hosting, registrar en platform, na jouw akkoord",
      "Klantportaal en maandrapport",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceEur: 799,
    summary: "Voor merken met meer producten, meer kanalen of meerdere merken.",
    features: [
      "Tot 3 merken",
      "Dagelijkse monitoring",
      "Alles uit Protect",
      "Meer zoekopdrachten per product en per land",
      "Voorrang bij takedowns",
      "Kwartaalgesprek over trends en nieuwe risico's",
    ],
  },
] as const;

/**
 * Larger organisations: no list price. Only promise what is offered today; details are agreed per customer.
 */
export const ENTERPRISE = {
  id: "enterprise",
  name: "Enterprise",
  summary: "Voor grotere organisaties, meerdere merken of meer landen.",
  features: [
    "Meer dan 3 merken of extra landen",
    "Monitoring en rapportage op maat",
    "Vaste contactpersoon voor jouw team",
    "Afspraken over werkwijze en machtigingen per merk",
  ],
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
