import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/siteUrl";
import { PAGE_KEYS, pathFor } from "@/site/i18n";

/** Public marketing pages only, in both languages, each with its hreflang alternates. */
export default function sitemap(): MetadataRoute.Sitemap {
  const url = (p: string) => `${SITE_URL}${p === "/" ? "/" : p}`;
  return PAGE_KEYS.flatMap((key) =>
    (["nl", "en"] as const).map((locale) => ({
      url: url(pathFor(key, locale)),
      changeFrequency: key === "home" ? ("monthly" as const) : ("yearly" as const),
      priority: key === "home" ? 1 : key === "scan" || key.startsWith("solution:") ? 0.8 : 0.3,
      alternates: { languages: { "nl-NL": url(pathFor(key, "nl")), en: url(pathFor(key, "en")), "x-default": url(pathFor(key, "nl")) } },
    })),
  );
}
