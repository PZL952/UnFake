import { ContactPage, type FormParams } from "@/site/components/FormPages";
import { PAGES } from "@/site/content/pages";
import { pageMetadata } from "@/site/metadata";

export const metadata = pageMetadata("contact", "en", { title: PAGES.en.contact.metaTitle, description: PAGES.en.contact.metaDescription });

export default async function Page({ searchParams }: { searchParams: Promise<FormParams> }) {
  return <ContactPage locale="en" params={await searchParams} />;
}
