/**
 * Public-site localization: Dutch is the default at the existing URLs, English lives under /en.
 * Every public page has a key; ROUTES maps it to its path in each language, so the language switcher and the
 * hreflang annotations always point to the equivalent page.
 */
export const LOCALES = ["nl", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "nl";

/** Cookie that remembers a language the visitor chose with the switcher (never set automatically). */
export const LANG_COOKIE = "unfake_lang";

export const SOLUTION_KEYS = ["fakeWebsites", "counterfeits", "impersonation", "advertising", "domains", "marketplaces"] as const;
export type SolutionKey = (typeof SOLUTION_KEYS)[number];

/** Localized slugs of the solution pages (/oplossingen/<nl> and /en/solutions/<en>). */
export const SOLUTION_SLUGS: Record<SolutionKey, Record<Locale, string>> = {
  fakeWebsites: { nl: "nepwebshops", en: "fake-website-protection" },
  counterfeits: { nl: "namaakproducten", en: "counterfeit-protection" },
  impersonation: { nl: "merkimitatie", en: "brand-impersonation" },
  advertising: { nl: "frauduleuze-advertenties", en: "fraudulent-advertising" },
  domains: { nl: "domeinmonitoring", en: "domain-monitoring" },
  marketplaces: { nl: "marketplace-bescherming", en: "marketplace-protection" },
};

export type PageKey = "home" | "scan" | "contact" | "about" | "privacy" | `solution:${SolutionKey}`;

const STATIC_ROUTES: Record<Exclude<PageKey, `solution:${string}`>, Record<Locale, string>> = {
  home: { nl: "/", en: "/en" },
  scan: { nl: "/gratis-scan", en: "/en/free-scan" },
  contact: { nl: "/contact", en: "/en/contact" },
  about: { nl: "/over-unfake", en: "/en/about" },
  privacy: { nl: "/privacy", en: "/en/privacy" },
};

export const PAGE_KEYS: PageKey[] = [...(Object.keys(STATIC_ROUTES) as PageKey[]), ...SOLUTION_KEYS.map((k) => `solution:${k}` as const)];

/** Path of a page in a language. */
export function pathFor(key: PageKey, locale: Locale): string {
  if (key.startsWith("solution:")) {
    const slug = SOLUTION_SLUGS[key.slice("solution:".length) as SolutionKey][locale];
    return locale === "nl" ? `/oplossingen/${slug}` : `/en/solutions/${slug}`;
  }
  return STATIC_ROUTES[key as keyof typeof STATIC_ROUTES][locale];
}

/** Home-page section anchors. Dutch ids stay as they were so existing inbound links keep working. */
export const ANCHORS = {
  solutions: { nl: "oplossingen", en: "solutions" },
  coverage: { nl: "dekking", en: "coverage" },
  how: { nl: "hoe-het-werkt", en: "how-it-works" },
  portal: { nl: "portaal", en: "portal" },
  pricing: { nl: "pakketten", en: "packages" },
  faq: { nl: "vragen", en: "faq" },
} as const satisfies Record<string, Record<Locale, string>>;

export const anchorHref = (a: keyof typeof ANCHORS, locale: Locale) => `${pathFor("home", locale)}#${ANCHORS[a][locale]}`;

/** Find the page key and language of a public path (for the language switcher). */
export function pageForPath(path: string): { key: PageKey; locale: Locale } | undefined {
  const clean = path.split(/[?#]/)[0]?.replace(/\/$/, "") || "/";
  for (const key of PAGE_KEYS) for (const locale of LOCALES) if (pathFor(key, locale) === clean) return { key, locale };
  return undefined;
}

/** Metadata alternates: canonical for this language plus hreflang for every language and x-default (Dutch). */
export function alternatesFor(key: PageKey, locale: Locale) {
  return {
    canonical: pathFor(key, locale),
    languages: { "nl-NL": pathFor(key, "nl"), en: pathFor(key, "en"), "x-default": pathFor(key, DEFAULT_LOCALE) },
  };
}

export const OG_LOCALE: Record<Locale, string> = { nl: "nl_NL", en: "en_GB" };

/** Tags put in front of the stored message so the team sees the request type and language without a schema change. */
export function requestTags(kind: "scan" | "demo" | "contact", locale: Locale): string {
  const tags = [locale === "en" ? "[EN]" : "", kind === "demo" ? "[Demo]" : kind === "contact" ? "[Contact]" : ""].filter(Boolean);
  return tags.join(" ");
}

export const isLocale = (v: unknown): v is Locale => v === "nl" || v === "en";
