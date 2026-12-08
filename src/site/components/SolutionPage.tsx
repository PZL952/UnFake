import Image from "next/image";
import Link from "next/link";
import { COMMON } from "../content/common";
import { SOLUTION_HEADINGS, SOLUTIONS } from "../content/solutions";
import { anchorHref, type Locale, pathFor, type SolutionKey } from "../i18n";
import { Faqs } from "./Faqs";
import { FinalCta } from "./HomePage";
import { ArrowRight } from "./icons";
import { breadcrumbLd, faqLd, JsonLd } from "./JsonLd";
import { Section } from "./Section";
import { btn, container, grid12, lead, note, panel } from "./styles";

/** Product screenshot (fictitious demo data) that best fits each solution. */
const SHOT: Record<SolutionKey, { file: string; w: number; h: number }> = {
  fakeWebsites: { file: "case-approval", w: 2400, h: 1300 },
  counterfeits: { file: "findings", w: 2400, h: 1350 },
  marketplaces: { file: "findings", w: 2400, h: 1350 },
  impersonation: { file: "overview", w: 2400, h: 1500 },
  advertising: { file: "case-evidence", w: 1560, h: 1534 },
  domains: { file: "overview", w: 2400, h: 1500 },
};

export function SolutionPage({ k, locale }: { k: SolutionKey; locale: Locale }) {
  const s = SOLUTIONS[locale][k];
  const h = SOLUTION_HEADINGS[locale];
  const c = COMMON[locale];
  const self = pathFor(`solution:${k}`, locale);
  const shot = SHOT[k];
  const square = shot.w / shot.h < 1.3;
  return (
    <main>
      <JsonLd data={breadcrumbLd([["Unfake", pathFor("home", locale)], [h.breadcrumb, anchorHref("solutions", locale)], [s.label, self]])} />
      <JsonLd data={faqLd(s.faqs)} />

      {/* Intro: left-aligned title and actions, product panel below. */}
      <section>
        <div className={`${container} pt-10 lg:pt-14`}>
          <nav aria-label="Breadcrumb" className={note}>
            <ol className="flex flex-wrap items-center gap-2">
              <li>
                <Link href={pathFor("home", locale)} className="hover:text-ink">
                  Unfake
                </Link>
              </li>
              <li aria-hidden>/</li>
              <li>
                <Link href={anchorHref("solutions", locale)} className="hover:text-ink">
                  {h.breadcrumb}
                </Link>
              </li>
              <li aria-hidden>/</li>
              <li aria-current="page" className="text-ink">
                {s.label}
              </li>
            </ol>
          </nav>
          <div className={`${grid12} mt-12 items-end gap-y-8 lg:mt-16`}>
            <h1 className="t-h1 lg:col-span-7">{s.title}</h1>
            <div className="lg:col-span-4 lg:col-start-9 lg:pb-2">
              <p className={lead}>{s.intro}</p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link href={pathFor("scan", locale)} className={btn.primary}>
                  {c.cta.scanLong}
                </Link>
                <Link href={anchorHref("how", locale)} className={btn.secondary}>
                  {c.cta.how}
                </Link>
              </div>
            </div>
          </div>
        </div>
        <figure className={`${container} mt-14 lg:mt-20`}>
          <div className={`${panel} p-3 sm:p-8 lg:p-12`}>
            <Image
              src={`/media/product/${shot.file}.webp`}
              alt={h.shot}
              width={shot.w}
              height={shot.h}
              priority
              sizes="(min-width: 1200px) 1104px, 100vw"
              className={`shot ${square ? "mx-auto max-w-[44rem]" : ""}`}
            />
          </div>
          <figcaption className={`${note} mt-3`}>{h.shot}</figcaption>
        </figure>
      </section>

      {/* The problem and what it costs: head row with the impact list. */}
      <Section title={h.threat} intro={s.threat}>
        <dl className="grid gap-x-10 sm:grid-cols-3">
          {s.impact.map(([title, text]) => (
            <div key={title} className="border-t border-line py-6">
              <dt className="text-[17px] font-[560] tracking-[-0.01em]">{title}</dt>
              <dd className="mt-1.5 text-[15.5px] leading-relaxed text-muted">{text}</dd>
            </div>
          ))}
        </dl>
      </Section>

      {/* Detect, handle, receive: three columns in one panel. */}
      <section className={container}>
        <div className={`${panel} grid divide-y divide-[#e1e3e1] md:grid-cols-3 md:divide-x md:divide-y-0`}>
          {(
            [
              [h.discover, s.discover],
              [h.handle, s.handle],
              [h.receive, s.receive],
            ] as const
          ).map(([title, items], i) => (
            <div key={title} className="p-7 lg:p-10">
              <p className="text-[13.5px] text-muted">{i + 1} / 3</p>
              <h2 className="t-h3 mt-2">{title}</h2>
              <ul className="mt-6 space-y-3 text-[15.5px] leading-relaxed">
                {items.map((it) => (
                  <li key={it} className="border-t border-[#e1e3e1] pt-3">
                    {it}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <Section layout="split" title={h.faq}>
        <Faqs items={s.faqs} />
      </Section>

      {/* Related solutions as an index. */}
      <section className={`${container} pb-[72px] sm:pb-24 lg:pb-32`}>
        <h2 className="text-[15px] font-[580]">{h.related}</h2>
        <ul className="mt-4 border-t border-ink">
          {s.related.map((r) => (
            <li key={r} className="border-b border-line">
              <Link href={pathFor(`solution:${r}`, locale)} className={`${grid12} group gap-y-2 py-6`}>
                <span className="t-h3 lg:col-span-4">{SOLUTIONS[locale][r].label}</span>
                <span className="text-[15.5px] leading-relaxed text-muted lg:col-span-7">{SOLUTIONS[locale][r].intro.split(". ")[0]}.</span>
                <span className="hidden justify-end pt-1 text-ink/30 transition-colors group-hover:text-ink lg:col-span-1 lg:flex">
                  <ArrowRight className="h-5 w-5" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <FinalCta locale={locale} title={h.cta} text={h.ctaLead} />
    </main>
  );
}
