import { PrivacyPage } from "@/site/components/FormPages";
import { PAGES } from "@/site/content/pages";
import { pageMetadata } from "@/site/metadata";

export const metadata = pageMetadata("privacy", "en", { title: PAGES.en.privacy.metaTitle, description: PAGES.en.privacy.metaDescription });

export default function Page() {
  return <PrivacyPage locale="en" />;
}
