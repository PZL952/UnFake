import "../globals.css";
import { SiteChrome } from "@/site/components/SiteChrome";
import { siteFontVars } from "@/site/fonts";
import { rootMetadata } from "@/site/metadata";

export const metadata = rootMetadata("en");

/** Root layout of the English public site under /en. */
export default function EnglishSiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={siteFontVars}>
      <body>
        <SiteChrome locale="en">{children}</SiteChrome>
      </body>
    </html>
  );
}
