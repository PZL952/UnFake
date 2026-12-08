import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/siteUrl";

/** Private areas are never crawled. Public pages also carry noindex until launch (see src/site/metadata.ts). */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/ops", "/portal", "/api", "/login", "/account", "/auth"] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
