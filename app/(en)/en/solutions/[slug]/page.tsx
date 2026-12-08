import { notFound } from "next/navigation";
import { SolutionPage } from "@/site/components/SolutionPage";
import { SOLUTIONS } from "@/site/content/solutions";
import { SOLUTION_KEYS, SOLUTION_SLUGS } from "@/site/i18n";
import { pageMetadata } from "@/site/metadata";

type Props = { params: Promise<{ slug: string }> };
const keyFor = (slug: string) => SOLUTION_KEYS.find((k) => SOLUTION_SLUGS[k].en === slug);

export const dynamicParams = false;
export const generateStaticParams = () => SOLUTION_KEYS.map((k) => ({ slug: SOLUTION_SLUGS[k].en }));

export async function generateMetadata({ params }: Props) {
  const k = keyFor((await params).slug);
  if (!k) return {};
  const s = SOLUTIONS.en[k];
  return pageMetadata(`solution:${k}`, "en", { title: s.metaTitle, description: s.metaDescription });
}

export default async function Page({ params }: Props) {
  const k = keyFor((await params).slug);
  if (!k) notFound();
  return <SolutionPage k={k} locale="en" />;
}
