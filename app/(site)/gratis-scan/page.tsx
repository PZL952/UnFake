import { type FormParams, ScanPage } from "@/site/components/FormPages";
import { PAGES } from "@/site/content/pages";
import { pageMetadata } from "@/site/metadata";

export const metadata = pageMetadata("scan", "nl", { title: PAGES.nl.scan.metaTitle, description: PAGES.nl.scan.metaDescription });

export default async function Page({ searchParams }: { searchParams: Promise<FormParams> }) {
  return <ScanPage locale="nl" params={await searchParams} />;
}
