import { AboutPage } from "@/site/components/FormPages";
import { PAGES } from "@/site/content/pages";
import { pageMetadata } from "@/site/metadata";

export const metadata = pageMetadata("about", "en", { title: PAGES.en.about.metaTitle, description: PAGES.en.about.metaDescription });

export default function Page() {
  return <AboutPage locale="en" />;
}
