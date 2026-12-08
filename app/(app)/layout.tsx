import type { Metadata } from "next";
import "../globals.css";
import { SITE_URL } from "@/lib/siteUrl";

/** Root layout for the private application (ops, portal, login, account). Never indexed. */
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Unfake", template: "%s · Unfake" },
  robots: { index: false, follow: false },
};

export default function AppRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="nl">
      <body>{children}</body>
    </html>
  );
}
