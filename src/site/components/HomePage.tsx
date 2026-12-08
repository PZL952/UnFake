import Image from "next/image";
import Link from "next/link";
import { ENTERPRISE, PLANS } from "@/lib/site";
import { COMMON } from "../content/common";
import { FAQ } from "../content/faq";
import { HOME, type Method } from "../content/home";
import { SOLUTIONS } from "../content/solutions";
import { ANCHORS, type Locale, pathFor, type SolutionKey } from "../i18n";
import { Faqs } from "./Faqs";
import { ArrowRight } from "./icons";
import { faqLd, JsonLd, organizationLd } from "./JsonLd";
import { Section } from "./Section";
import { btn, container, grid12, lead, note } from "./styles";

/** Order of the solutions index: the threats brands ask about most come first. */
const ORDER: SolutionKey[] = ["fakeWebsites", "counterfeits", "marketplaces", "impersonation", "advertising", "domains"];
export const pad = (i: number) => String(i + 1).padStart(2, "0");

export function HomePage({ locale }: { locale: Locale }) {
  const t = HOME[locale];
  const c = COMMON[locale];
  const faqs = FAQ[locale];
  const packages = [
    ...PLANS.map((p) => ({ id: p.id, name: p.name, x: p[locale], href: `${pathFor("scan", locale)}?plan=${p.id}`, cta: t.pricing.startScan })),
    { id: ENTERPRISE.id, name: ENTERPRISE.name, x: ENTERPRISE[locale], href: `${pathFor("contact", locale)}?plan=${ENTERPRISE.id}`, cta: c.cta.contact },
  ];

  return (
    <main>
      <JsonLd data={organizationLd()} />
      <JsonLd data={faqLd(faqs)} />

      {/* Hero: type first, then the real product. */}
      <section>
        <div className={`${container} pt-14 pb-14 sm:pt-20 lg:pt-28 lg:pb-20`}>
          <div className={`${grid12} items-end gap-y-10`}>
            <div className="lg:col-span-8">
              <h1 className="display text-[2.75rem] sm:text-[4rem] lg:text-[4.5rem] xl:text-[5.25rem]">
                {t.hero.title.split(/(?<=\.) /).map((line) => (
                  <span key={line} className="block">
                    {line}
                  </span>
                ))}
              </h1>
            </div>
            <div className="lg:col-span-4 lg:pb-2">
              <p className="text-[17px] leading-[1.6] text-charcoal/80">{t.hero.lead}</p>
              <form action={pathFor("scan", locale)} method="get" className="mt-7">
                <label htmlFor="hero-website" className="fmono text-xs font-normal text-muted">
                  {t.hero.inputLabel}
                </label>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row lg:flex-col">
                  <input
                    id="hero-website"
                    name="website"
                    required
                    maxLength={300}
                    placeholder={c.form.websitePlaceholder}
                    autoComplete="url"
                    className="mt-0 min-w-0 flex-1 rounded-[5px] border border-charcoal/25 bg-white px-3.5 py-3 text-base text-charcoal shadow-none placeholder:text-charcoal/40 focus:border-charcoal focus:ring-0"
                  />
                  <button type="submit" className={btn.primary}>
                    {t.hero.submit}
                  </button>
                </div>
              </form>
              <p className={`${note} mt-4`}>{t.hero.points.join(" · ")}</p>
            </div>
          </div>
        </div>
        <figure className={`${container} pb-20 lg:pb-28`}>
          <Image
            src="/media/product/case-approval.webp"
            alt={t.hero.shotCaption}
            width={2400}
            height={1300}
            priority
            sizes="(min-width: 1200px) 1136px, 100vw"
            className="shot h-auto"
          />
          <figcaption className={`${note} mt-3 flex flex-wrap justify-between gap-x-6 gap-y-1`}>
            <span>{t.hero.shotCaption}</span>
            <span className="text-charcoal">Protect what&apos;s real.</span>
          </figcaption>
        </figure>
      </section>

      {/* Solutions: an index, not a card grid. */}
      <Section id={ANCHORS.solutions[locale]} index="01" label={t.solutions.kicker} title={t.solutions.title} intro={t.solutions.lead} wide>
        <ol className="border-b border-line">
          {ORDER.map((k, i) => {
            const s = t.solutions.items[k];
            return (
              <li key={k} className="border-t border-line">
                <Link href={pathFor(`solution:${k}`, locale)} className={`${grid12} group gap-y-3 py-7 transition-colors hover:bg-white/70 lg:py-8`}>
                  <span className="fmono pt-1.5 text-[13px] text-muted lg:col-span-1">{pad(i)}</span>
                  <h3 className="heading text-2xl lg:col-span-3 lg:text-[1.75rem]">{s.title}</h3>
                  <p className="leading-relaxed text-charcoal/80 lg:col-span-4 lg:pt-1">{s.threat}</p>
                  <p className="text-[15px] leading-relaxed text-muted lg:col-span-3 lg:pt-1">
                    <span className="fmono block text-xs text-charcoal/60">{t.solutions.find}</span>
                    {s.find}
                  </p>
                  <span className="hidden justify-end pt-2 text-charcoal/30 transition-colors group-hover:text-brand lg:col-span-1 lg:flex">
                    <ArrowRight className="h-5 w-5" />
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </Section>

      {/* Impact: plain list plus three sourced figures. */}
      <Section
        index="02"
        label={t.impact.kicker}
        title={t.impact.title}
        intro={t.impact.lead}
        footer={
          <figure className="mt-20 lg:mt-24">
            <figcaption className={note}>{t.impact.factsTitle}</figcaption>
            <ul className="mt-4 grid border-t border-charcoal md:grid-cols-3">
              {t.impact.facts.map((f, i) => (
                <li key={f.value} className={`flex flex-col border-b border-line py-8 md:border-b-0 md:pr-8 ${i > 0 ? "md:border-l md:pl-8" : ""}`}>
                  <p className="display text-[3.5rem] whitespace-nowrap tabular-nums lg:text-[4.5rem]">{f.value}</p>
                  <p className="mt-4 flex-1 leading-relaxed text-charcoal/80">{f.label}</p>
                  <a href={f.url} target="_blank" rel="noopener noreferrer" className={`${note} mt-6 underline decoration-charcoal/20 underline-offset-4 hover:text-charcoal`}>
                    {f.source}
                  </a>
                </li>
              ))}
            </ul>
            <p className={`${note} mt-4 md:mt-6`}>{t.impact.factsNote}</p>
          </figure>
        }
      >
        <dl className="grid gap-x-10 sm:grid-cols-2">
          {t.impact.items.map(([title, text]) => (
            <div key={title} className="border-t border-line py-5">
              <dt className="font-medium">{title}</dt>
              <dd className="mt-1.5 leading-relaxed text-muted">{text}</dd>
            </div>
          ))}
        </dl>
      </Section>

      {/* How it works: the one dark section, so the process reads as the spine of the service. */}
      <Section id={ANCHORS.how[locale]} index="03" label={t.how.kicker} title={t.how.title} intro={t.how.lead} tone="dark" wide>
        <ol className="grid gap-y-10 border-t border-white/15 pt-8 md:grid-cols-2 md:gap-x-8 lg:grid-cols-5 lg:gap-x-0 lg:gap-y-0">
          {t.how.steps.map((s, i) => (
            <li key={s.title} className={`flex flex-col lg:px-6 ${i === 0 ? "lg:pl-0" : "lg:border-l lg:border-white/15"} ${i === 4 ? "lg:pr-0" : ""}`}>
              <p className="fmono flex justify-between gap-3 text-[13px]">
                <span className="text-mint">{pad(i)}</span>
                <span className="text-white/55">{s.who}</span>
              </p>
              <h3 className="heading mt-6 text-2xl">{s.title}</h3>
              <p className="mt-3 text-[15px] leading-relaxed text-white/65">{s.text}</p>
            </li>
          ))}
        </ol>
        <p className="fmono mt-14 max-w-3xl border-t border-white/15 pt-6 text-[13px] leading-relaxed text-white/60">{t.how.note}</p>
      </Section>

      {/* Portal: real screenshots with fictitious data. */}
      <Section id={ANCHORS.portal[locale]} index="04" label={t.portal.kicker} title={t.portal.title} intro={t.portal.lead} tone="white" wide>
        <div className={`${grid12} gap-y-12`}>
          <figure className="lg:col-span-8">
            <Image src="/media/product/findings.webp" alt={t.portal.shots.findings} width={2400} height={1350} sizes="(min-width: 1024px) 740px, 100vw" className="shot h-auto" />
            <figcaption className={`${note} mt-3`}>
              <span className="text-charcoal">A</span> {t.portal.shots.findings}
            </figcaption>
          </figure>
          <dl className="lg:col-span-4">
            {t.portal.features.map(([title, text]) => (
              <div key={title} className="border-t border-line py-4 first:border-t-0 first:pt-0">
                <dt className="font-medium">{title}</dt>
                <dd className="mt-1 text-[15px] leading-relaxed text-muted">{text}</dd>
              </div>
            ))}
          </dl>
          <figure className="lg:col-span-5">
            <Image src="/media/product/case-evidence.webp" alt={t.portal.shots.evidence} width={1560} height={1534} sizes="(min-width: 1024px) 460px, 100vw" className="shot h-auto" />
            <figcaption className={`${note} mt-3`}>
              <span className="text-charcoal">B</span> {t.portal.shots.evidence}
            </figcaption>
          </figure>
          <figure className="lg:col-span-7 lg:mt-24">
            <Image src="/media/product/report.webp" alt={t.portal.shots.report} width={2400} height={1500} sizes="(min-width: 1024px) 650px, 100vw" className="shot h-auto" />
            <figcaption className={`${note} mt-3`}>
              <span className="text-charcoal">C</span> {t.portal.shots.report}
            </figcaption>
          </figure>
        </div>
        <p className={`${note} mt-10`}>{t.portal.caption}</p>
      </Section>

      {/* Coverage: a table of channels and how each is read. */}
      <Section id={ANCHORS.coverage[locale]} index="05" label={t.coverage.kicker} title={t.coverage.title} intro={t.coverage.lead} wide>
        <div className="border-b border-line">
          {t.coverage.groups.map((g) => {
            const methods = (Object.keys(t.coverage.legend) as Method[]).filter((m) => g.items.some(([, im]) => im === m));
            const target = g.link.slice("solution:".length) as SolutionKey;
            return (
              <div key={g.title} className={`${grid12} gap-y-4 border-t border-line py-7`}>
                <div className="lg:col-span-4">
                  <h3 className="heading text-xl">{g.title}</h3>
                  <Link href={pathFor(g.link, locale)} className={`${btn.text} mt-2 text-sm`}>
                    {c.cta.learnMore} {SOLUTIONS[locale][target].label.toLowerCase()}
                  </Link>
                </div>
                <dl className="space-y-3 lg:col-span-8">
                  {methods.map((m) => (
                    <div key={m} className="grid gap-x-6 gap-y-1 sm:grid-cols-[13rem_1fr]">
                      <dt className="fmono pt-0.5 text-[13px] text-muted">{t.coverage.legend[m]}</dt>
                      <dd className="leading-relaxed">
                        {g.items
                          .filter(([, im]) => im === m)
                          .map(([name]) => name)
                          .join(", ")}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            );
          })}
        </div>
        <div className={`${grid12} mt-8 gap-y-3`}>
          <p className="leading-relaxed text-charcoal/80 lg:col-span-8 lg:col-start-5">{t.coverage.note}</p>
          <p className={`${note} lg:col-span-8 lg:col-start-5`}>{t.coverage.disclaimer}</p>
        </div>
      </Section>

      {/* Principles. */}
      <Section index="06" label={t.why.kicker} title={t.why.title}>
        <dl className="grid gap-x-10 sm:grid-cols-2">
          {t.why.items.map(([title, text]) => (
            <div key={title} className="border-t border-line py-5">
              <dt className="font-medium">{title}</dt>
              <dd className="mt-1.5 leading-relaxed text-muted">{text}</dd>
            </div>
          ))}
        </dl>
      </Section>

      {/* Packages: what differs per package. No prices on the site; those follow the free scan. */}
      <Section id={ANCHORS.pricing[locale]} index="07" label={t.pricing.kicker} title={t.pricing.title} intro={t.pricing.lead} tone="white" wide>
        <div className="grid border-t border-charcoal lg:grid-cols-3">
          {packages.map((p, i) => (
            <div key={p.id} className={`flex flex-col border-b border-line py-10 last:border-b-0 lg:border-b-0 lg:py-12 ${i > 0 ? "lg:border-l lg:pl-10" : ""} ${i < 2 ? "lg:pr-10" : ""}`}>
              <p className="fmono text-[13px] text-muted">{pad(i)}</p>
              <h3 className="heading mt-4 text-[2rem]">{p.name}</h3>
              <p className="mt-3 leading-relaxed text-charcoal/80 lg:min-h-[3.25rem]">{p.x.summary}</p>
              <dl className="mt-8 border-t border-line text-[15px]">
                {[
                  [t.pricing.brands, p.x.brands],
                  [t.pricing.frequency, p.x.frequency],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 border-b border-line py-3">
                    <dt className="text-muted">{k}</dt>
                    <dd className="text-right font-medium">{v}</dd>
                  </div>
                ))}
              </dl>
              <ul className="mt-6 flex-1 space-y-2.5 text-[15px] leading-relaxed">
                {p.x.features.map((f) => (
                  <li key={f} className="flex gap-3">
                    <span aria-hidden className="mt-[0.75em] h-px w-3 shrink-0 bg-charcoal/50" />
                    {f}
                  </li>
                ))}
              </ul>
              <Link href={p.href} className={`${i === 1 ? btn.primary : btn.secondary} mt-10 self-start`}>
                {p.cta}
              </Link>
            </div>
          ))}
        </div>
        <div className={`${grid12} mt-2 gap-y-3 border-t border-line pt-6 lg:mt-0`}>
          <p className="font-medium lg:col-span-5">{t.pricing.afterScan}</p>
          <p className={`${note} lg:col-span-6 lg:col-start-7`}>{t.pricing.note}</p>
        </div>
      </Section>

      {/* FAQ. */}
      <Section
        id={ANCHORS.faq[locale]}
        index="08"
        label={t.faq.kicker}
        title={t.faq.title}
        intro={
          <Link href={pathFor("contact", locale)} className={btn.text}>
            {c.cta.talk} <ArrowRight />
          </Link>
        }
      >
        <Faqs items={faqs} />
      </Section>

      <FinalCta locale={locale} title={t.final.title} text={t.final.lead} />
    </main>
  );
}

/** Closing call to action, shared by the home and solution pages. */
export function FinalCta({ locale, title, text }: { locale: Locale; title: string; text: string }) {
  const c = COMMON[locale];
  return (
    <section className="border-t border-line">
      <div className={`${container} py-24 lg:py-36`}>
        <div className={`${grid12} items-end gap-y-10`}>
          <h2 className="display text-[2.5rem] sm:text-[3.5rem] lg:col-span-8 lg:text-[4.25rem]">{title}</h2>
          <div className="lg:col-span-4">
            <p className={lead}>{text}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={pathFor("scan", locale)} className={btn.primary}>
                {c.cta.scanLong}
              </Link>
              <Link href={pathFor("contact", locale)} className={btn.secondary}>
                {c.cta.talk}
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
