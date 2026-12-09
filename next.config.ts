import type { NextConfig } from "next";

const config: NextConfig = {
  // Discovery uses undici directly (SSRF-guarded dispatchers); keep it out of the bundle.
  // onnxruntime-node (SSCD photo check) is a native module: loaded from node_modules at run time.
  serverExternalPackages: ["undici", "puppeteer-core", "@sparticuz/chromium", "onnxruntime-node"],
  // The PDF route needs the compressed Chromium build shipped with @sparticuz/chromium.
  outputFileTracingIncludes: {
    "/ops/brands/*/sales-report/pdf": ["./node_modules/@sparticuz/chromium/bin/**", "./node_modules/@fontsource/inter/files/inter-latin-*-normal.woff2"],
    "/ops/brands/*/sales-report": ["./node_modules/@fontsource/inter/files/inter-latin-*-normal.woff2"],
    // Scans run in the cron tick: the SSCD model (25 MB, see src/discovery/sscd.ts).
    // The tracer finds onnxruntime's binding but not the shared library it loads.
    "/api/cron/tick": ["./models/sscd-int8.onnx", "./node_modules/.pnpm/onnxruntime-node@*/node_modules/onnxruntime-node/bin/napi-v6/linux/x64/libonnxruntime.so.1"],
  },
  // Only the Linux x64 CPU build of onnxruntime is needed on Vercel; the CUDA provider alone is 270 MB.
  outputFileTracingExcludes: {
    "*": [
      "**/onnxruntime-node/bin/napi-v6/win32/**",
      "**/onnxruntime-node/bin/napi-v6/darwin/**",
      "**/onnxruntime-node/bin/napi-v6/linux/arm64/**",
      "**/libonnxruntime_providers_cuda.so",
      "**/libonnxruntime_providers_tensorrt.so",
      "**/libonnxruntime_providers_shared.so",
    ],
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
