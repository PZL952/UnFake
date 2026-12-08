import { ContactPage, type FormParams } from "@/site/components/FormPages";
import { PAGES } from "@/site/content/pages";
import { pageMetadata } from "@/site/metadata";

export const metadata = pageMetadata("contact", "nl", { title: PAGES.nl.contact.metaTitle, description: PAGES.nl.contact.metaDescription });

export default async function Page({ searchParams }: { searchParams: Promise<FormParams> }) {
  return <ContactPage locale="nl" params={await searchParams} />;
}
