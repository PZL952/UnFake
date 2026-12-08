import "../globals.css";
import { SiteChrome } from "@/site/components/SiteChrome";
import { rootMetadata } from "@/site/metadata";

export const metadata = rootMetadata("nl");

/** Root layout of the Dutch public site (default language, existing URLs). */
export default function DutchSiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="nl">
      <body>
        <SiteChrome locale="nl">{children}</SiteChrome>
      </body>
    </html>
  );
}
