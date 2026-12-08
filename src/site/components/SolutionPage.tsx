import Image from "next/image";
import Link from "next/link";
import { COMMON } from "../content/common";
import { SOLUTION_HEADINGS, SOLUTIONS } from "../content/solutions";
import { anchorHref, type Locale, pathFor, type SolutionKey } from "../i18n";
import { Faqs } from "./Faqs";
import { FinalCta, pad } from "./HomePage";
import { ArrowRight } from "./icons";
import { breadcrumbLd, faqLd, JsonLd } from "./JsonLd";
import { Section } from "./Section";
import { btn, container, grid12, note } from "./styles";

/** Product screenshot (fictitious demo data) that best fits each solution, and how wide it sits on the grid. */
const SHOT: Record<SolutionKey, { file: string; w: number; h: number; span: string }> = {
  fakeWebsites: { file: "case-approval", w: 2400, h: 1300, span: "lg:col-span-12" },
  counterfeits: { file: "findings", w: 2400, h: 1350, span: "lg:col-span-10" },
  marketplaces: { file: "findings", w: 2400, h: 1350, span: "lg:col-span-10" },
  impersonation: { file: "overview", w: 2400, h: 1500, span: "lg:col-span-10" },
  advertising: { file: "case-evidence", w: 1560, h: 1534, span: "lg:col-span-7" },
  domains: { file: "overview", w: 2400, h: 1500, span: "lg:col-span-10" },
};

export function SolutionPage({ k, locale }: { k: SolutionKey; locale: Locale }) {
  const s = SOLUTIONS[locale][k];
  const h = SOLUTION_HEADINGS[locale];
  const c = COMMON[locale];
  const self = pathFor(`solution:${k}`, locale);
  const shot = SHOT[k];
  return (
    <main>
      <JsonLd data={breadcrumbLd([["Unfake", pathFor("home", locale)], [h.breadcrumb, anchorHref("solutions", locale)], [s.label, self]])} />
      <JsonLd data={faqLd(s.faqs)} />

      <section>
        <div className={`${container} pt-10 pb-14 lg:pt-14 lg:pb-20`}>
          <nav aria-label="Breadcrumb" className={note}>
            <ol className="flex flex-wrap items-center gap-2">
              <li>
                <Link href={pathFor("home", locale)} className="hover:text-charcoal">
                  Unfake
                </Link>
              </li>
              <li aria-hidden>/</li>
              <li>
                <Link href={anchorHref("solutions", locale)} className="hover:text-charcoal">
                  {h.breadcrumb}
                </Link>
              </li>
              <li aria-hidden>/</li>
              <li aria-current="page" className="text-charcoal">
                {s.label}
              </li>
            </ol>
          </nav>
          <div className={`${grid12} mt-14 items-end gap-y-10 lg:mt-20`}>
            <h1 className="display text-[2.5rem] sm:text-[3.5rem] lg:col-span-8 lg:text-[4.5rem]">{s.title}</h1>
            <div className="lg:col-span-4 lg:pb-2">
              <p className="text-[17px] leading-[1.6] text-charcoal/80">{s.intro}</p>
              <div className="mt-8 flex flex-wrap gap-3">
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
        <div className={`${container} pb-20 lg:pb-28`}>
          <figure className={grid12}>
            <div className={shot.span}>
              <Image
                src={`/media/product/${shot.file}.webp`}
                alt={h.shot}
                width={shot.w}
                height={shot.h}
                priority
                sizes="(min-width: 1200px) 1136px, 100vw"
                className="shot h-auto"
              />
              <figcaption className={`${note} mt-3`}>{h.shot}</figcaption>
            </div>
          </figure>
        </div>
      </section>

      <Section index="01" label={h.kicker} title={h.threat} intro={s.threat}>
        <h3 className="fmono text-[13px] text-muted">{h.impact}</h3>
        <dl className="mt-4 grid gap-x-10 sm:grid-cols-2">
          {s.impact.map(([title, text]) => (
            <div key={title} className="border-t border-line py-5">
              <dt className="font-medium">{title}</dt>
              <dd className="mt-1.5 leading-relaxed text-muted">{text}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <section className="bg-charcoal text-white">
        <div className={`${container} py-20 sm:py-24 lg:py-32`}>
          <div className="grid gap-y-12 md:grid-cols-3">
            {(
              [
                [h.discover, s.discover],
                [h.handle, s.handle],
                [h.receive, s.receive],
              ] as const
            ).map(([title, items], i) => (
              <div key={title} className={`md:px-8 ${i === 0 ? "md:pl-0" : "md:border-l md:border-white/15"} ${i === 2 ? "md:pr-0" : ""}`}>
                <p className="fmono text-[13px] text-mint">{pad(i + 1)}</p>
                <h2 className="heading mt-5 text-2xl lg:text-[1.75rem]">{title}</h2>
                <ul className="mt-6 border-t border-white/15">
                  {items.map((it) => (
                    <li key={it} className="border-b border-white/15 py-3 text-[15px] leading-relaxed text-white/75">
                      {it}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      <Section index="05" label={s.label} title={h.faq}>
        <Faqs items={s.faqs} />
      </Section>

      <section className="border-t border-line">
        <div className={`${container} py-16 lg:py-20`}>
          <h2 className={note}>{h.related}</h2>
          <ul className="mt-4 border-t border-charcoal">
            {s.related.map((r) => (
              <li key={r} className="border-b border-line">
                <Link href={pathFor(`solution:${r}`, locale)} className={`${grid12} group gap-y-2 py-6 hover:bg-white/70`}>
                  <span className="heading text-xl lg:col-span-4">{SOLUTIONS[locale][r].label}</span>
                  <span className="leading-relaxed text-muted lg:col-span-7">{SOLUTIONS[locale][r].intro.split(". ")[0]}.</span>
                  <span className="hidden justify-end pt-1 text-charcoal/30 group-hover:text-brand lg:col-span-1 lg:flex">
                    <ArrowRight className="h-5 w-5" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <FinalCta locale={locale} title={h.cta} text={h.ctaLead} />
    </main>
  );
}
