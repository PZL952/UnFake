import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Unfake – Protect what's real", template: "%s · Unfake" },
  description: "Managed brand protection for e-commerce brands in the Netherlands and Belgium.",
  robots: { index: false }, // until the marketing site (Phase 4) is ready
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
