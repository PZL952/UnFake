import Link from "next/link";
import { ENTERPRISE, PLANS } from "@/lib/site";
import { COMMON } from "../content/common";
import { FAQ } from "../content/faq";
import { HOME } from "../content/home";
import { ANCHORS, type Locale, pathFor, type SolutionKey } from "../i18n";
import { Faqs } from "./Faqs";
import { ArrowRight, Check } from "./icons";
import { faqLd, JsonLd, organizationLd } from "./JsonLd";
import { Section } from "./Section";
import { btn, container, grid12, lead, note, panel } from "./styles";
import { Compare } from "./visuals/Compare";
import { CounterfeitScan } from "./visuals/CounterfeitScan";
import { DomainNetwork } from "./visuals/DomainNetwork";
import { EvidenceFile } from "./visuals/EvidenceFile";
import { HeroMonitor } from "./visuals/HeroMonitor";
import { Lifecycle } from "./visuals/Lifecycle";
import { PartnerFlow } from "./visuals/PartnerFlow";
import { SourceWall } from "./visuals/SourceWall";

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

  return (
    <main>
      <JsonLd data={organizationLd()} />
      <JsonLd data={faqLd(faqs)} />

      {/* Hero: centred statement and scan bar, then the monitoring visual. */}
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
          <div className={`${panel} p-4 sm:p-8 lg:p-12`}>
            <HeroMonitor locale={locale} />
          </div>
          <figcaption className={`${note} mt-3 text-center`}>{t.monitor.caption}</figcaption>
        </figure>
      </section>

      {/* Sources: big and deliberately unspecific, shown as marks. */}
      <Section id={ANCHORS.coverage[locale]} title={t.sources.title} intro={t.sources.lead}>
        <SourceWall locale={locale} />
      </Section>

      {/* The managed loop, interactive. */}
      <Section id={ANCHORS.how[locale]} title={t.flow.title} intro={t.flow.lead} tone="panel">
        <Lifecycle locale={locale} />
      </Section>

      {/* What we find: one visual per threat, each answering "how do you spot it?". */}
      <Section id={ANCHORS.solutions[locale]} layout="center" title={t.stories.title} intro={t.stories.lead}>
        <Story kicker={t.stories.items.fakeWebsites.title} title={t.stories.webshop.title} text={t.stories.webshop.lead} more={`${t.stories.more} ${t.stories.items.fakeWebsites.title.toLowerCase()}`} href={pathFor("solution:fakeWebsites", locale)} wide>
          <Compare locale={locale} variant="shop" />
        </Story>
        <Story kicker={t.stories.items.counterfeits.title} title={t.stories.counterfeit.title} text={t.stories.counterfeit.lead} more={`${t.stories.more} ${t.stories.items.counterfeits.title.toLowerCase()}`} href={pathFor("solution:counterfeits", locale)}>
          <CounterfeitScan locale={locale} />
        </Story>
        <Story kicker={t.stories.items.domains.title} title={t.stories.network.title} text={t.stories.network.lead} more={`${t.stories.more} ${t.stories.items.domains.title.toLowerCase()}`} href={pathFor("solution:domains", locale)} reverse>
          <DomainNetwork locale={locale} />
        </Story>
        <Story kicker={locale === "nl" ? "Onderzoek en bewijs" : "Investigation and evidence"} title={t.stories.evidence.title} text={t.stories.evidence.lead}>
          <EvidenceFile locale={locale} />
        </Story>

        <div className="mt-20 lg:mt-28">
          <p className="text-[13.5px] font-[540] text-muted">{t.stories.all}</p>
          <ul className="mt-4 grid border-t border-line sm:grid-cols-2 lg:grid-cols-3">
            {ORDER.map((k) => (
              <li key={k} className="border-b border-line">
                <Link href={pathFor(`solution:${k}`, locale)} className="group flex items-start justify-between gap-4 py-5 pr-2 sm:pr-8">
                  <span>
                    <span className="block text-[17px] font-[560] tracking-[-0.01em]">{t.stories.items[k].title}</span>
                    <span className="mt-1 block text-[14.5px] leading-relaxed text-muted">{t.stories.items[k].threat}</span>
                  </span>
                  <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-ink/30 transition-transform group-hover:translate-x-0.5 group-hover:text-ink" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </Section>

      {/* Impact: sourced market figures in a bento. */}
      <Section title={t.impact.title} intro={t.impact.lead} tone="panel">
        <ul className="grid gap-3 lg:grid-cols-12 lg:grid-rows-2">
          {t.impact.facts.map((f, i) => (
            <li
              key={f.value}
              className={`flex flex-col justify-between gap-8 rounded-[20px] p-7 lg:rounded-[24px] lg:p-9 ${i === 0 ? "bg-ink text-white lg:col-span-7 lg:row-span-2" : "bg-white lg:col-span-5"}`}
            >
              <p className={`t-num whitespace-nowrap ${i === 0 ? "text-[min(4.5rem,18vw)] lg:text-[7rem]" : "text-[min(3.5rem,14vw)] lg:text-[4rem]"}`}>{f.value}</p>
              <div>
                <p className={`max-w-[28rem] leading-snug ${i === 0 ? "text-[19px] font-[500] tracking-[-0.015em]" : "text-[16px]"}`}>{f.label}</p>
                <a href={f.url} target="_blank" rel="noopener noreferrer" className={`mt-3 inline-block text-[13.5px] underline underline-offset-4 ${i === 0 ? "text-white/60 decoration-white/30 hover:text-white" : "text-muted decoration-ink/20 hover:text-ink"}`}>
                  {f.source}
                </a>
              </div>
            </li>
          ))}
        </ul>
      </Section>

      {/* Managed service: your brand, Unfake, what you see. */}
      <Section id={ANCHORS.portal[locale]} title={t.partner.title} intro={t.partner.lead}>
        <PartnerFlow locale={locale} />
        <dl className="mt-12 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-4">
          {t.partner.points.map(([title, text]) => (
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

/** One threat story on the home page: short copy beside (or above, when wide) its visual. */
function Story({ kicker, title, text, more, href, reverse, wide, children }: { kicker: string; title: string; text: string; more?: string; href?: string; reverse?: boolean; wide?: boolean; children: React.ReactNode }) {
  const copy = (
    <div className={wide ? "lg:col-span-8" : `lg:col-span-4 ${reverse ? "lg:order-2 lg:col-start-9" : ""}`}>
      <p className="text-[13.5px] font-[540] text-brand">{kicker}</p>
      <h3 className="mt-3 text-[28px] leading-[1.15] font-[520] tracking-[-0.025em] sm:text-[32px]">{title}</h3>
      <p className="mt-4 text-[16.5px] leading-relaxed text-muted">{text}</p>
      {more && href && (
        <Link href={href} className={`${btn.text} mt-5 text-[15px]`}>
          {more} <ArrowRight />
        </Link>
      )}
    </div>
  );
  return (
    <div className={`${grid12} mt-20 items-center gap-y-8 first:mt-16 lg:mt-28 lg:first:mt-20`}>
      {copy}
      <div className={wide ? "lg:col-span-12" : `lg:col-span-8 ${reverse ? "lg:order-1" : ""}`}>{children}</div>
    </div>
  );
}
