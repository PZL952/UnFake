import Image from "next/image";
import Link from "next/link";
import { ENTERPRISE, PLANS } from "@/lib/site";
import { COMMON } from "../content/common";
import { FAQ } from "../content/faq";
import { HOME, type Method } from "../content/home";
import { SOLUTIONS } from "../content/solutions";
import { ANCHORS, type Locale, pathFor, type SolutionKey } from "../i18n";
import { Faqs } from "./Faqs";
import { ArrowRight, Check } from "./icons";
import { faqLd, JsonLd, organizationLd } from "./JsonLd";
import { Section } from "./Section";
import { btn, container, grid12, lead, note, panel } from "./styles";

/** Order of the solutions index: the threats brands ask about most come first. */
const ORDER: SolutionKey[] = ["fakeWebsites", "counterfeits", "marketplaces", "impersonation", "advertising", "domains"];
export const pad = (i: number) => String(i + 1).padStart(2, "0");

/** Website field plus button in one white bar (hero and closing call to action). Opens the scan form prefilled. */
export function ScanBar({ locale, id }: { locale: Locale; id: string }) {
  const t = HOME[locale].hero;
  const c = COMMON[locale];
  return (
    <form
      action={pathFor("scan", locale)}
      method="get"
      className="mx-auto flex w-full max-w-[34rem] flex-col gap-2 rounded-[16px] bg-white p-2 text-left shadow-[0_0_0_1px_rgba(14,15,15,0.10),0_18px_40px_-28px_rgba(14,15,15,0.35)] sm:flex-row"
    >
      <label htmlFor={id} className="sr-only">
        {t.inputLabel}
      </label>
      <input
        id={id}
        name="website"
        required
        maxLength={300}
        placeholder={c.form.websitePlaceholder}
        autoComplete="url"
        className="mt-0 h-12 min-w-0 flex-1 rounded-[10px] border-0 bg-transparent px-3.5 text-[16px] text-ink shadow-none placeholder:text-ink/40 focus:ring-2 focus:ring-brand/20"
      />
      <button type="submit" className={btn.primary}>
        {t.submit} <ArrowRight />
      </button>
    </form>
  );
}

export function HomePage({ locale }: { locale: Locale }) {
  const t = HOME[locale];
  const c = COMMON[locale];
  const faqs = FAQ[locale];
  const packages = [
    ...PLANS.map((p) => ({ id: p.id, name: p.name, x: p[locale], href: `${pathFor("scan", locale)}?plan=${p.id}`, cta: t.pricing.startScan })),
    { id: ENTERPRISE.id, name: ENTERPRISE.name, x: ENTERPRISE[locale], href: `${pathFor("contact", locale)}?plan=${ENTERPRISE.id}`, cta: c.cta.contact },
  ];
  const counted = t.coverage.groups.filter((g) => g.link !== "solution:fakeWebsites" && g.link !== "solution:domains");

  return (
    <main>
      <JsonLd data={organizationLd()} />
      <JsonLd data={faqLd(faqs)} />

      {/* Hero: centred statement, scan bar, then the real product. */}
      <section>
        <div className={`${container} pt-16 text-center sm:pt-24 lg:pt-28`}>
          <h1 className="t-h1 mx-auto max-w-[15ch]">{t.hero.title}</h1>
          <p className="mt-4 text-[20px] font-[540] tracking-[-0.02em] text-brand sm:text-[24px]">Protect what&apos;s real.</p>
          <p className={`${lead} mx-auto mt-6 max-w-[36rem]`}>{t.hero.lead}</p>
          <div className="mt-9">
            <ScanBar locale={locale} id="hero-website" />
          </div>
          <ul className="mx-auto mt-5 flex max-w-[34rem] flex-wrap justify-center gap-x-5 gap-y-2 text-[14px] text-muted">
            {t.hero.points.map((p) => (
              <li key={p} className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-brand" /> {p}
              </li>
            ))}
          </ul>
        </div>
        <figure className={`${container} mt-16 lg:mt-20`}>
          <div className={`${panel} p-3 sm:p-8 lg:p-12`}>
            <Image
              src="/media/product/case-approval.webp"
              alt={t.hero.shotCaption}
              width={2400}
              height={1300}
              priority
              sizes="(min-width: 1200px) 1104px, 100vw"
              className="shot"
            />
          </div>
          <figcaption className={`${note} mt-3 text-center`}>{t.hero.shotCaption}</figcaption>
        </figure>
      </section>

      {/* How it works: steps left, product right. */}
      <Section
        id={ANCHORS.how[locale]}
        layout="split"
        title={t.how.title}
        intro={t.how.lead}
        aside={
          <>
            <ol className="space-y-7 border-l border-line">
              {t.how.steps.map((s, i) => (
                <li key={s.title} className="relative pl-6">
                  {i === 0 && <span aria-hidden className="absolute top-0 -left-px h-full w-px bg-ink" />}
                  <p className="text-[13.5px] text-muted">
                    {locale === "nl" ? "Stap" : "Step"} {i + 1} · {s.who}
                  </p>
                  <h3 className="t-h3 mt-1">{s.title}</h3>
                  <p className="mt-1.5 text-[15.5px] leading-relaxed text-muted">{s.text}</p>
                </li>
              ))}
            </ol>
            <p className={`${note} mt-8 max-w-[34rem]`}>{t.how.note}</p>
          </>
        }
      >
        <figure className="lg:sticky lg:top-24">
          <div className={`${panel} p-3 sm:p-6 lg:p-8`}>
            <Image src="/media/product/findings.webp" alt={t.portal.shots.findings} width={2400} height={1350} sizes="(min-width: 1024px) 560px, 100vw" className="shot" />
          </div>
          <figcaption className={`${note} mt-3`}>{t.portal.shots.findings}</figcaption>
        </figure>
      </Section>

      {/* Impact: head row, sourced figures in a bento, consequences as a list. */}
      <Section title={t.impact.title} intro={t.impact.lead}>
        <ul className="grid gap-3 lg:grid-cols-12 lg:grid-rows-2">
          {t.impact.facts.map((f, i) => (
            <li
              key={f.value}
              className={`flex flex-col justify-between gap-8 rounded-[20px] p-7 lg:rounded-[24px] lg:p-9 ${i === 0 ? "bg-panel-2 lg:col-span-7 lg:row-span-2" : "bg-panel lg:col-span-5"}`}
            >
              <p className={`t-num whitespace-nowrap ${i === 0 ? "text-[min(4.5rem,18vw)] lg:text-[7rem]" : "text-[min(3.5rem,14vw)] lg:text-[4rem]"}`}>{f.value}</p>
              <div>
                <p className={`max-w-[28rem] leading-snug ${i === 0 ? "text-[19px] font-[500] tracking-[-0.015em]" : "text-[16px]"}`}>{f.label}</p>
                <a href={f.url} target="_blank" rel="noopener noreferrer" className={`${note} mt-3 inline-block underline decoration-ink/20 underline-offset-4 hover:text-ink`}>
                  {f.source}
                </a>
              </div>
            </li>
          ))}
        </ul>
        <p className={`${note} mt-4`}>{t.impact.factsNote}</p>
        <dl className="mt-16 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
          {t.impact.items.map(([title, text]) => (
            <div key={title} className="border-t border-line py-6">
              <dt className="text-[17px] font-[560] tracking-[-0.01em]">{title}</dt>
              <dd className="mt-1.5 text-[15.5px] leading-relaxed text-muted">{text}</dd>
            </div>
          ))}
        </dl>
      </Section>

      {/* Solutions: an index of rows, the whole row is the link. */}
      <Section id={ANCHORS.solutions[locale]} layout="center" title={t.solutions.title} intro={t.solutions.lead} tone="panel">
        <ol className="overflow-hidden rounded-[20px] bg-white lg:rounded-[24px]">
          {ORDER.map((k, i) => {
            const s = t.solutions.items[k];
            return (
              <li key={k} className={i > 0 ? "border-t border-line" : ""}>
                <Link href={pathFor(`solution:${k}`, locale)} className={`${grid12} group gap-y-2 px-6 py-7 transition-colors hover:bg-[#fafbfa] lg:px-10 lg:py-8`}>
                  <span className="text-[13.5px] text-muted tabular-nums lg:col-span-1 lg:pt-1">{pad(i)}</span>
                  <h3 className="t-h3 lg:col-span-3">{s.title}</h3>
                  <p className="text-[15.5px] leading-relaxed lg:col-span-4">{s.threat}</p>
                  <p className="text-[14.5px] leading-relaxed text-muted lg:col-span-3">
                    <span className="block text-[13px] font-[560] text-ink/70">{t.solutions.find}</span>
                    {s.find}
                  </p>
                  <span className="hidden justify-end pt-1 text-ink/30 transition-colors group-hover:text-ink lg:col-span-1 lg:flex">
                    <ArrowRight className="h-5 w-5" />
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </Section>

      {/* Coverage: counts per channel group, then how each channel is read. */}
      <Section id={ANCHORS.coverage[locale]} title={t.coverage.title} intro={t.coverage.lead}>
        <dl className="grid grid-cols-3 gap-4 border-b border-line pb-10 sm:gap-8">
          {counted.map((g) => (
            <div key={g.title}>
              <dt className="sr-only">{g.title}</dt>
              <dd className="t-num text-[2.5rem] sm:text-[3.5rem]">{g.items.length}</dd>
              <dd className="mt-2 text-[14px] leading-snug text-muted">{g.title}</dd>
            </div>
          ))}
        </dl>
        <div className="divide-y divide-line">
          {t.coverage.groups.map((g) => {
            const methods = (Object.keys(t.coverage.legend) as Method[]).filter((m) => g.items.some(([, im]) => im === m));
            const target = g.link.slice("solution:".length) as SolutionKey;
            return (
              <div key={g.title} className={`${grid12} gap-y-4 py-8`}>
                <div className="lg:col-span-4">
                  <h3 className="t-h3">{g.title}</h3>
                  <Link href={pathFor(g.link, locale)} className={`${btn.text} mt-2 text-[14.5px]`}>
                    {c.cta.learnMore} {SOLUTIONS[locale][target].label.toLowerCase()}
                  </Link>
                </div>
                <dl className="space-y-4 lg:col-span-8">
                  {methods.map((m) => (
                    <div key={m} className="grid gap-x-6 gap-y-1 sm:grid-cols-[14rem_1fr]">
                      <dt className="pt-0.5 text-[14px] text-muted">{t.coverage.legend[m]}</dt>
                      <dd className="leading-relaxed">
                        {g.items
                          .filter(([, im]) => im === m)
                          .map(([name]) => name)
                          .join(" · ")}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            );
          })}
        </div>
        <div className={`${grid12} mt-4 gap-y-3 border-t border-line pt-8`}>
          <p className="leading-relaxed lg:col-span-8 lg:col-start-5">{t.coverage.note}</p>
          <p className={`${note} lg:col-span-8 lg:col-start-5`}>{t.coverage.disclaimer}</p>
        </div>
      </Section>

      {/* Portal: product left, features right. */}
      <Section
        id={ANCHORS.portal[locale]}
        layout="split"
        reverse
        title={t.portal.title}
        intro={t.portal.lead}
        tone="panel"
        aside={
          <dl className="border-t border-[#e1e3e1]">
            {t.portal.features.map(([title, text]) => (
              <div key={title} className="border-b border-[#e1e3e1] py-4">
                <dt className="font-[560]">{title}</dt>
                <dd className="mt-1 text-[15.5px] leading-relaxed text-muted">{text}</dd>
              </div>
            ))}
          </dl>
        }
      >
        <figure>
          <div className="relative lg:pb-[34%]">
            <Image src="/media/product/report.webp" alt={t.portal.shots.report} width={2400} height={1500} sizes="(min-width: 1024px) 520px, 100vw" className="shot lg:w-[84%]" />
            <Image
              src="/media/product/case-evidence.webp"
              alt={t.portal.shots.evidence}
              width={1560}
              height={1534}
              sizes="(min-width: 1024px) 300px, 100vw"
              className="shot mt-4 lg:absolute lg:right-0 lg:bottom-0 lg:mt-0 lg:w-[52%]"
            />
          </div>
          <figcaption className={`${note} mt-4`}>
            {t.portal.shots.report} · {t.portal.shots.evidence}. {t.portal.caption}
          </figcaption>
        </figure>
      </Section>

      {/* Principles: centred heading, four columns of short statements. */}
      <Section layout="center" title={t.why.title}>
        <dl className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-4">
          {t.why.items.map(([title, text]) => (
            <div key={title} className="border-t border-line py-6">
              <dt className="text-[17px] font-[560] tracking-[-0.01em]">{title}</dt>
              <dd className="mt-1.5 text-[15.5px] leading-relaxed text-muted">{text}</dd>
            </div>
          ))}
        </dl>
      </Section>

      {/* Packages: three columns in one panel, no prices. */}
      <Section id={ANCHORS.pricing[locale]} title={t.pricing.title} intro={t.pricing.lead}>
        <div className={`${panel} grid divide-y divide-[#e1e3e1] lg:grid-cols-3 lg:divide-x lg:divide-y-0`}>
          {packages.map((p, i) => (
            <div key={p.id} className="flex flex-col p-7 lg:p-10">
              <h3 className="text-[28px] font-[540] tracking-[-0.025em]">{p.name}</h3>
              <p className="mt-2 text-[15.5px] leading-relaxed text-muted lg:min-h-[3rem]">{p.x.summary}</p>
              <dl className="mt-7 text-[15px]">
                {[
                  [t.pricing.brands, p.x.brands],
                  [t.pricing.frequency, p.x.frequency],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 border-t border-[#e1e3e1] py-3">
                    <dt className="text-muted">{k}</dt>
                    <dd className="text-right font-[560]">{v}</dd>
                  </div>
                ))}
              </dl>
              <ul className="mt-5 flex-1 space-y-2.5 border-t border-[#e1e3e1] pt-6 text-[15px] leading-relaxed">
                {p.x.features.map((f) => (
                  <li key={f} className="flex gap-2.5">
                    <Check className="mt-[0.3em] h-4 w-4 shrink-0 text-brand" />
                    {f}
                  </li>
                ))}
              </ul>
              <Link href={p.href} className={`${i === 1 ? btn.primary : btn.secondary} mt-9 w-full`}>
                {p.cta}
              </Link>
            </div>
          ))}
        </div>
        <div className={`${grid12} mt-8 gap-y-3`}>
          <p className="font-[540] lg:col-span-6">{t.pricing.afterScan}</p>
          <p className={`${note} lg:col-span-5 lg:col-start-8`}>{t.pricing.note}</p>
        </div>
      </Section>

      {/* FAQ. */}
      <Section
        id={ANCHORS.faq[locale]}
        layout="split"
        title={t.faq.title}
        aside={
          <Link href={pathFor("contact", locale)} className={btn.secondary}>
            {c.cta.talk}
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
    <section className={`${container} pb-[72px] sm:pb-24 lg:pb-32`}>
      <div className="rounded-[20px] bg-tint px-5 py-16 text-center sm:px-10 lg:rounded-[24px] lg:py-24">
        <h2 className="t-h2 mx-auto max-w-[20ch]">{title}</h2>
        <p className={`${lead} mx-auto mt-5 max-w-[34rem]`}>{text}</p>
        <div className="mt-9">
          <ScanBar locale={locale} id="final-website" />
        </div>
        <p className="mt-5 text-[14.5px] text-muted">
          <Link href={pathFor("contact", locale)} className={btn.text}>
            {c.cta.talk}
          </Link>
        </p>
      </div>
    </section>
  );
}
