import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Unfake – Protect what's real", template: "%s · Unfake" },
  description: "Merkbescherming voor webshops en merken in Nederland en België: wij vinden nep-webshops en misbruik van je merk en laten ze offline halen.",
  robots: { index: false }, // until company details and copy are final
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="nl">
      <body>{children}</body>
    </html>
  );
}
