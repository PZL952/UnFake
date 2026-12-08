import type { NextConfig } from "next";

const config: NextConfig = {
  // Discovery uses undici directly (SSRF-guarded dispatchers); keep it out of the bundle.
  serverExternalPackages: ["undici", "puppeteer-core", "@sparticuz/chromium"],
  // The PDF route needs the compressed Chromium build shipped with @sparticuz/chromium.
  outputFileTracingIncludes: {
    "/ops/brands/*/sales-report/pdf": ["./node_modules/@sparticuz/chromium/bin/**", "./node_modules/@fontsource/inter/files/inter-latin-*-normal.woff2"],
    "/ops/brands/*/sales-report": ["./node_modules/@fontsource/inter/files/inter-latin-*-normal.woff2"],
  },
  // Type checking runs via `pnpm typecheck` (tsc) in CI and before commits.
  typescript: { ignoreBuildErrors: true },
  poweredByHeader: false,
  // One branded 404 for unmatched URLs: the app has separate root layouts per language and for the private app.
  experimental: { globalNotFound: true },
  // Section anchors, not pages: send the bare solutions paths to the home-page section.
  async redirects() {
    return [
      { source: "/oplossingen", destination: "/#oplossingen", permanent: false },
      { source: "/en/solutions", destination: "/en#solutions", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
    ];
  },
};

export default config;
