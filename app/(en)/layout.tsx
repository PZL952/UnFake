import "../globals.css";
import { SiteChrome } from "@/site/components/SiteChrome";
import { rootMetadata } from "@/site/metadata";

export const metadata = rootMetadata("en");

/** Root layout of the English public site under /en. */
export default function EnglishSiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <SiteChrome locale="en">{children}</SiteChrome>
      </body>
    </html>
  );
}
