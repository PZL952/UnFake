import { PrivacyPage } from "@/site/components/FormPages";
import { PAGES } from "@/site/content/pages";
import { pageMetadata } from "@/site/metadata";

export const metadata = pageMetadata("privacy", "nl", { title: PAGES.nl.privacy.metaTitle, description: PAGES.nl.privacy.metaDescription });

export default function Page() {
  return <PrivacyPage locale="nl" />;
}
