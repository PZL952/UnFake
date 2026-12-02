import type { Metadata } from "next";
import "./globals.css";
import { SITE_URL } from "@/lib/siteUrl";

const description =
  "Merkbescherming voor webshops en merken in Nederland en België: wij vinden nep-webshops en misbruik van je merk en laten ze offline halen.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Unfake – Protect what's real", template: "%s · Unfake" },
  description,
  openGraph: { type: "website", locale: "nl_NL", siteName: "Unfake", title: "Unfake – Protect what's real", description },
  twitter: { card: "summary_large_image" },
  robots: { index: false }, // until company details and copy are final
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="nl">
      <body>{children}</body>
    </html>
  );
}
