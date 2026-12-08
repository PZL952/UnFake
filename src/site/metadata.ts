import type { Metadata } from "next";
import { SITE_URL } from "@/lib/siteUrl";
import { alternatesFor, type Locale, OG_LOCALE, type PageKey } from "./i18n";

/** Root metadata per language. The site stays noindex until launch (company details and copy final). */
export function rootMetadata(locale: Locale): Metadata {
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: "Unfake – Protect what's real", template: "%s · Unfake" },
    openGraph: { type: "website", locale: OG_LOCALE[locale], siteName: "Unfake" },
    twitter: { card: "summary_large_image" },
    robots: { index: false, follow: true }, // until launch; see docs/WEBSITE.md
  };
}

/** Page metadata: unique title and description, canonical, hreflang alternates and Open Graph. */
export function pageMetadata(key: PageKey, locale: Locale, p: { title: string; description: string; absoluteTitle?: boolean }): Metadata {
  const alternates = alternatesFor(key, locale);
  return {
    title: p.absoluteTitle ? { absolute: p.title } : p.title,
    description: p.description,
    alternates,
    openGraph: { type: "website", locale: OG_LOCALE[locale], siteName: "Unfake", title: p.title, description: p.description, url: alternates.canonical },
  };
}
