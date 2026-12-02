/** Canonical public URL for metadata, robots and sitemap. Set NEXT_PUBLIC_SITE_URL once the real domain is live. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://unfake-vert.vercel.app").replace(/\/$/, "");
