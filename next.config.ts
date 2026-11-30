import type { NextConfig } from "next";

const config: NextConfig = {
  // Discovery uses undici directly (SSRF-guarded dispatchers); keep it out of the bundle.
  serverExternalPackages: ["undici"],
  // Type checking runs via `pnpm typecheck` (tsc) in CI and before commits.
  typescript: { ignoreBuildErrors: true },
  poweredByHeader: false,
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
