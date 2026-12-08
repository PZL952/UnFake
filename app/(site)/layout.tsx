import "../globals.css";
import { SiteChrome } from "@/site/components/SiteChrome";
import { siteFontVars } from "@/site/fonts";
import { rootMetadata } from "@/site/metadata";

export const metadata = rootMetadata("nl");

/** Root layout of the Dutch public site (default language, existing URLs). */
export default function DutchSiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="nl" className={siteFontVars}>
      <body>
        <SiteChrome locale="nl">{children}</SiteChrome>
      </body>
    </html>
  );
}
