import { COMPANY } from "@/lib/site";
import { SITE_URL } from "@/lib/siteUrl";
import type { Faq } from "../content/faq";

/** Structured data script. `<` is escaped so content can never close the script tag. */
export function JsonLd({ data }: { data: object }) {
  // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON-LD needs a raw script body; input is our own content, escaped.
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

/** Organization: only facts we can stand behind (name, URL, logo, contact e-mail when configured). */
export const organizationLd = () => ({
  "@context": "https://schema.org",
  "@type": "Organization",
  name: COMPANY.legalName ?? COMPANY.name,
  brand: "Unfake",
  url: SITE_URL,
  logo: `${SITE_URL}/icon.svg`,
  slogan: "Protect what's real.",
  ...(COMPANY.email ? { email: COMPANY.email } : {}),
});

export const faqLd = (faqs: Faq[]) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
});

export const breadcrumbLd = (items: [name: string, path: string][]) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: items.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: `${SITE_URL}${path}` })),
});
