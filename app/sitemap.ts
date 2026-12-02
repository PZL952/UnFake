import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/siteUrl";

/** Public marketing pages only. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE_URL}/`, changeFrequency: "monthly", priority: 1 },
    { url: `${SITE_URL}/gratis-scan`, changeFrequency: "yearly", priority: 0.8 },
    { url: `${SITE_URL}/privacy`, changeFrequency: "yearly", priority: 0.2 },
  ];
}
