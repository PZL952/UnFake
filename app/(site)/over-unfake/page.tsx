import { AboutPage } from "@/site/components/FormPages";
import { PAGES } from "@/site/content/pages";
import { pageMetadata } from "@/site/metadata";

export const metadata = pageMetadata("about", "nl", { title: PAGES.nl.about.metaTitle, description: PAGES.nl.about.metaDescription });

export default function Page() {
  return <AboutPage locale="nl" />;
}
