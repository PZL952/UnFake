import { type FormParams, ScanPage } from "@/site/components/FormPages";
import { PAGES } from "@/site/content/pages";
import { pageMetadata } from "@/site/metadata";

export const metadata = pageMetadata("scan", "en", { title: PAGES.en.scan.metaTitle, description: PAGES.en.scan.metaDescription });

export default async function Page({ searchParams }: { searchParams: Promise<FormParams> }) {
  return <ScanPage locale="en" params={await searchParams} />;
}
