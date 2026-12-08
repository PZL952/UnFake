import Image from "next/image";
import Link from "next/link";
import { ENTERPRISE, PLANS } from "@/lib/site";
import { COMMON } from "../content/common";
import { FAQ } from "../content/faq";
import { HOME, type Method } from "../content/home";
import { SOLUTIONS } from "../content/solutions";
import { ANCHORS, type Locale, pathFor, SOLUTION_KEYS, type SolutionKey } from "../i18n";
import { Faqs } from "./Faqs";
import { HeroMonitor } from "./HeroMonitor";
import { ArrowRight, Check, ICONS } from "./icons";
import { faqLd, JsonLd, organizationLd } from "./JsonLd";
import { btn, container, h2, kicker, lead } from "./styles";

const METHOD_STYLE: Record<Method, string> = {
  api: "bg-mint",
  data: "bg-sky-400",
  search: "bg-amber-400",
  public: "bg-white/50",
};

export function HomePage({ locale }: { locale: Locale }) {
  const t = HOME[locale];
  const c = COMMON[locale];
  const faqs = FAQ[locale];
  const cards = [...SOLUTION_KEYS.filter((k) => k !== "marketplaces"), "unauthorized"] as const;
  const cardTarget = (k: (typeof cards)[number]): SolutionKey => (k === "unauthorized" ? "impersonation" : k);
  const cardLink = (k: (typeof cards)[number]) => pathFor(`solution:${cardTarget(k)}`, locale);

  return (
    <main>
      <JsonLd data={organizationLd()} />
      <JsonLd data={faqLd(faqs)} />

      {/* A. Hero */}
      <section className="glow relative overflow-hidden">
        <div aria-hidden className="grid-bg absolute inset-0" />
        <div className={`${container} relative grid items-center gap-14 pt-14 pb-20 lg:grid-cols-[1.1fr_1fr] lg:pt-24 lg:pb-28`}>
          <div className="rise">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium tracking-[0.12em] text-white/70 uppercase">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-mint" /> {t.hero.eyebrow}
            </p>
            <h1 className="mt-6 text-[2.75rem] leading-[1.05] font-bold tracking-tight text-balance sm:text-6xl lg:text-[4.25rem]">{t.hero.title}</h1>
            <p className="mt-4 text-2xl font-semibold text-mint">Protect what&apos;s real.</p>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-white/65">{t.hero.lead}</p>
            <form action={pathFor("scan", locale)} method="get" className="mt-9 flex max-w-xl flex-col gap-2 rounded-2xl border border-white/15 bg-white/5 p-2 sm:flex-row sm:rounded-full">
              <label htmlFor="hero-website" className="sr-only">
                {t.hero.inputLabel}
              </label>
              <input
                id="hero-website"
                name="website"
                required
                maxLength={300}
                placeholder={c.form.websitePlaceholder}
                autoComplete="url"
                className="mt-0 min-w-0 flex-1 rounded-full border-0 bg-transparent px-4 py-3 text-base text-white shadow-none placeholder:text-white/55 focus:ring-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
              />
              <button type="submit" className={btn.primary}>
                {c.cta.scanLong} <ArrowRight />
              </button>
            </form>
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-white/55">
              {t.hero.points.map((p) => (
                <span key={p} className="inline-flex items-center gap-1.5">
                  <Check className="h-4 w-4 text-mint" /> {p}
                </span>
              ))}
              <Link href={`#${ANCHORS.how[locale]}`} className="text-white/80 underline decoration-white/30 underline-offset-4 hover:text-white">
                {c.cta.how}
              </Link>
            </div>
          </div>
          <div className="rise [animation-delay:150ms]">
            <HeroMonitor locale={locale} />
          </div>
        </div>
        <div className="relative border-t border-white/10">
          <dl className={`${container} grid gap-6 py-8 sm:grid-cols-2 lg:grid-cols-4`}>
            {t.pillars.map(([title, text], i) => (
              <div key={title} className="flex gap-3">
                <span className="text-sm font-semibold text-mint tabular-nums">0{i + 1}</span>
                <div>
                  <dt className="font-semibold">{title}</dt>
                  <dd className="mt-1 text-sm leading-relaxed text-white/55">{text}</dd>
                </div>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <div className="light-zone">
        {/* C. Solutions */}
        <section id={ANCHORS.solutions[locale]} className="scroll-mt-20">
          <div className={`${container} py-20 lg:py-28`}>
            <p className={kicker}>{t.solutions.kicker}</p>
            <h2 className={h2}>{t.solutions.title}</h2>
            <p className={lead}>{t.solutions.lead}</p>
            <ul className="mt-12 grid gap-px overflow-hidden rounded-3xl border border-white/10 bg-white/10 md:grid-cols-2 lg:grid-cols-3">
              {cards.map((k) => {
                const s = t.solutions.items[k];
                return (
                  <li key={k} className="reveal flex flex-col bg-panel p-7">
                    <span className="grid h-11 w-11 place-items-center rounded-xl bg-mint/10 text-mint">{ICONS[k]}</span>
                    <h3 className="mt-5 text-xl font-semibold">{s.title}</h3>
                    <p className="mt-2 leading-relaxed text-white/70">{s.threat}</p>
                    <dl className="mt-5 flex-1 space-y-3 border-t border-white/10 pt-5 text-sm">
                      <div>
                        <dt className="font-semibold text-white/55">{t.solutions.find}</dt>
                        <dd className="mt-0.5 leading-relaxed text-white/75">{s.find}</dd>
                      </div>
                      <div>
                        <dt className="font-semibold text-white/55">{t.solutions.get}</dt>
                        <dd className="mt-0.5 leading-relaxed text-white/75">{s.get}</dd>
                      </div>
                    </dl>
                    <Link href={cardLink(k)} className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-mint hover:underline">
                      {c.cta.learnMore} {SOLUTIONS[locale][cardTarget(k)].label.toLowerCase()} <ArrowRight />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        {/* E. Business impact */}
        <section className="border-y border-white/10 bg-white/[0.03]">
          <div className={`${container} py-20 lg:py-28`}>
            <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
              <div>
                <p className={kicker}>{t.impact.kicker}</p>
                <h2 className={h2}>{t.impact.title}</h2>
                <p className={lead}>{t.impact.lead}</p>
              </div>
              <ul className="grid gap-x-10 sm:grid-cols-2">
                {t.impact.items.map(([title, text]) => (
                  <li key={title} className="reveal border-t border-white/10 py-5">
                    <h3 className="font-semibold">{title}</h3>
                    <p className="mt-1.5 leading-relaxed text-white/60">{text}</p>
                  </li>
                ))}
              </ul>
            </div>
            <figure className="mt-16">
              <figcaption className="text-sm font-semibold text-white/55">{t.impact.factsTitle}</figcaption>
              <ul className="mt-4 grid gap-px overflow-hidden rounded-3xl border border-white/10 bg-white/10 md:grid-cols-3">
                {t.impact.facts.map((f) => (
                  <li key={f.value} className="flex flex-col bg-panel p-7">
                    <p className="text-4xl font-bold tracking-tight whitespace-nowrap text-mint tabular-nums sm:text-5xl">{f.value}</p>
                    <p className="mt-3 flex-1 leading-relaxed text-white/70">{f.label}</p>
                    <p className="mt-5 text-xs font-medium tracking-wide text-white/55 uppercase">
                      <a href={f.url} target="_blank" rel="noopener noreferrer" className="underline decoration-white/20 underline-offset-2 hover:text-white">
                        {f.source}
                      </a>
                    </p>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-white/55">{t.impact.factsNote}</p>
            </figure>
          </div>
        </section>

        {/* D. Coverage */}
        <section id={ANCHORS.coverage[locale]} className="scroll-mt-20">
          <div className={`${container} py-20 lg:py-28`}>
            <p className={kicker}>{t.coverage.kicker}</p>
            <h2 className={h2}>{t.coverage.title}</h2>
            <p className={lead}>{t.coverage.lead}</p>
            <ul aria-label={locale === "nl" ? "Legenda" : "Legend"} className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/65">
              {(Object.keys(t.coverage.legend) as Method[]).map((m) => (
                <li key={m} className="inline-flex items-center gap-2">
                  <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${METHOD_STYLE[m]}`} /> {t.coverage.legend[m]}
                </li>
              ))}
            </ul>
            <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {t.coverage.groups.map((g, i) => (
                <div key={g.title} className={`reveal flex flex-col rounded-2xl border border-white/10 bg-panel p-6 ${i === 1 ? "lg:row-span-2" : ""}`}>
                  <h3 className="font-semibold">{g.title}</h3>
                  <ul className="mt-4 flex-1 space-y-2.5">
                    {g.items.map(([name, m]) => (
                      <li key={name} className="flex items-center gap-2.5 text-sm text-white/80">
                        <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${METHOD_STYLE[m]}`} />
                        {name}
                        <span className="sr-only"> ({t.coverage.legend[m]})</span>
                      </li>
                    ))}
                  </ul>
                  <Link href={pathFor(g.link, locale)} className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-mint hover:underline">
                    {c.cta.learnMore} {SOLUTIONS[locale][g.link.slice(9) as SolutionKey].label.toLowerCase()} <ArrowRight />
                  </Link>
                </div>
              ))}
            </div>
            <p className="mt-8 max-w-3xl text-sm leading-relaxed text-white/60">{t.coverage.note}</p>
            <p className="mt-2 max-w-3xl text-xs leading-relaxed text-white/55">{t.coverage.disclaimer}</p>
          </div>
        </section>
      </div>

      {/* F. How it works */}
      <section id={ANCHORS.how[locale]} className="scroll-mt-20 border-y border-white/10">
        <div className={`${container} py-20 lg:py-28`}>
          <p className={kicker}>{t.how.kicker}</p>
          <h2 className={h2}>{t.how.title}</h2>
          <p className={lead}>{t.how.lead}</p>
          <ol className="mt-14 grid gap-4 md:grid-cols-2 lg:grid-cols-5">
            {t.how.steps.map((s, i) => (
              <li key={s.title} className="reveal relative flex flex-col rounded-2xl border border-white/10 bg-panel p-6">
                <div className="flex items-center justify-between">
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-mint text-sm font-bold text-ink tabular-nums">{i + 1}</span>
                  <span className="rounded-full border border-white/15 px-2.5 py-0.5 text-xs text-white/60">{s.who}</span>
                </div>
                <h3 className="mt-5 text-lg font-semibold">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-white/65">{s.text}</p>
              </li>
            ))}
          </ol>
          <p className="mt-8 max-w-3xl border-l-2 border-mint pl-4 text-sm leading-relaxed text-white/65">{t.how.note}</p>
        </div>
      </section>

      <div className="light-zone">
        {/* G. Portal */}
        <section id={ANCHORS.portal[locale]} className="scroll-mt-20">
          <div className={`${container} py-20 lg:py-28`}>
            <div className="grid items-start gap-12 lg:grid-cols-[0.85fr_1.15fr]">
              <div>
                <p className={kicker}>{t.portal.kicker}</p>
                <h2 className={h2}>{t.portal.title}</h2>
                <p className={lead}>{t.portal.lead}</p>
                <dl className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-1">
                  {t.portal.features.map(([title, text]) => (
                    <div key={title} className="flex gap-3">
                      <span aria-hidden className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-mint/15 text-mint">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                      <div>
                        <dt className="font-semibold">{title}</dt>
                        <dd className="mt-0.5 text-sm leading-relaxed text-white/60">{text}</dd>
                      </div>
                    </div>
                  ))}
                </dl>
              </div>
              <figure className="reveal">
                <div className="overflow-hidden rounded-2xl border border-white/10 bg-panel shadow-2xl shadow-black/20">
                  <div className="flex items-center gap-2 border-b border-white/10 px-4 py-2.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                    <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                    <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                    <span className="ml-3 truncate rounded-md bg-white/5 px-3 py-0.5 text-xs text-white/55">unfake / portal</span>
                  </div>
                  <video className="block aspect-[16/10] w-full bg-white" autoPlay muted loop playsInline preload="metadata" poster="/media/portal-tour.jpg" aria-label={t.portal.videoCaption}>
                    <source src="/media/portal-tour.mp4" type="video/mp4" />
                    <source src="/media/portal-tour.webm" type="video/webm" />
                  </video>
                </div>
                <figcaption className="mt-3 text-center text-xs text-white/55">{t.portal.videoCaption}</figcaption>
                <ul className="mt-6 grid grid-cols-3 gap-3">
                  {t.portal.shots.map(([file, label]) => (
                    <li key={file}>
                      <Image
                        src={`/media/portal/${file}.webp`}
                        alt={label}
                        width={1152}
                        height={720}
                        sizes="(min-width: 1024px) 220px, 30vw"
                        className="aspect-[16/10] w-full rounded-lg border border-white/10 object-cover object-top"
                      />
                      <p className="mt-1.5 text-xs text-white/55">{label}</p>
                    </li>
                  ))}
                </ul>
              </figure>
            </div>
          </div>
        </section>

        {/* H. Why Unfake */}
        <section className="border-y border-white/10 bg-white/[0.03]">
          <div className={`${container} py-20 lg:py-28`}>
            <p className={kicker}>{t.why.kicker}</p>
            <h2 className={h2}>{t.why.title}</h2>
            <dl className="mt-12 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
              {t.why.items.map(([title, text]) => (
                <div key={title} className="reveal border-t-2 border-mint/60 pt-4">
                  <dt className="font-semibold">{title}</dt>
                  <dd className="mt-2 text-sm leading-relaxed text-white/60">{text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* I. Pricing */}
        <section id={ANCHORS.pricing[locale]} className="scroll-mt-20">
          <div className={`${container} py-20 lg:py-28`}>
            <p className={kicker}>{t.pricing.kicker}</p>
            <h2 className={h2}>{t.pricing.title}</h2>
            <p className={lead}>{t.pricing.lead}</p>
            <div className="mt-12 grid gap-6 lg:grid-cols-3">
              {PLANS.map((p) => {
                const x = p[locale];
                const featured = p.id === "growth";
                return (
                  <div key={p.id} className={`reveal relative flex flex-col rounded-3xl border bg-panel p-8 ${featured ? "border-mint shadow-xl shadow-black/10" : "border-white/10"}`}>
                    {featured && <p className="absolute -top-3 left-8 rounded-full bg-mint px-3 py-1 text-xs font-semibold text-ink">{t.pricing.popular}</p>}
                    <h3 className="text-xl font-semibold">{p.name}</h3>
                    <p className="mt-1 min-h-12 text-sm text-white/60">{x.summary}</p>
                    <p className="mt-6 flex items-baseline gap-1.5">
                      <span className="text-5xl font-bold tracking-tight tabular-nums">€{p.priceEur}</span>
                      <span className="text-white/55">{t.pricing.perMonth}</span>
                    </p>
                    <p className="mt-1 text-xs text-white/55">{t.pricing.exVat}</p>
                    <PlanFacts rows={[[t.pricing.brands, x.brands], [t.pricing.frequency, x.frequency]]} />
                    <Features items={x.features} />
                    <Link href={`${pathFor("scan", locale)}?plan=${p.id}`} className={`mt-8 ${featured ? btn.primary : btn.secondary}`}>
                      {t.pricing.startScan}
                    </Link>
                  </div>
                );
              })}
              <div className="reveal flex flex-col rounded-3xl border border-white/10 p-8">
                <h3 className="text-xl font-semibold">{ENTERPRISE.name}</h3>
                <p className="mt-1 min-h-12 text-sm text-white/60">{ENTERPRISE[locale].summary}</p>
                <p className="mt-6 text-4xl leading-[3rem] font-bold tracking-tight">{t.pricing.onRequest}</p>
                <p className="mt-1 text-xs text-white/55">{t.pricing.exVat}</p>
                <PlanFacts rows={[[t.pricing.brands, ENTERPRISE[locale].brands], [t.pricing.frequency, ENTERPRISE[locale].frequency]]} />
                <Features items={ENTERPRISE[locale].features} />
                <Link href={`${pathFor("contact", locale)}?plan=${ENTERPRISE.id}`} className={`mt-8 ${btn.secondary}`}>
                  {c.cta.contact}
                </Link>
              </div>
            </div>
            <p className="mt-6 max-w-3xl text-sm text-white/55">{t.pricing.note}</p>
          </div>
        </section>

        {/* J. FAQ */}
        <section id={ANCHORS.faq[locale]} className="scroll-mt-20 border-t border-white/10">
          <div className={`${container} grid gap-10 py-20 lg:grid-cols-[0.7fr_1.3fr] lg:py-28`}>
            <div>
              <p className={kicker}>{t.faq.kicker}</p>
              <h2 className={h2}>{t.faq.title}</h2>
              <Link href={pathFor("contact", locale)} className="mt-6 inline-flex items-center gap-1.5 font-semibold text-mint hover:underline">
                {c.cta.talk} <ArrowRight />
              </Link>
            </div>
            <Faqs items={faqs} />
          </div>
        </section>
      </div>

      {/* K. Final CTA */}
      <FinalCta locale={locale} title={t.final.title} text={t.final.lead} />
    </main>
  );
}

function PlanFacts({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="mt-6 divide-y divide-white/10 border-y border-white/10 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-4 py-2.5">
          <dt className="text-white/55">{k}</dt>
          <dd className="text-right font-medium">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Features({ items }: { items: readonly string[] }) {
  return (
    <ul className="mt-6 flex-1 space-y-3 text-sm text-white/75">
      {items.map((f) => (
        <li key={f} className="flex gap-3">
          <Check className="mt-0.5 h-4 w-4 shrink-0 text-mint" />
          {f}
        </li>
      ))}
    </ul>
  );
}

/** Closing call to action, shared by the home and solution pages. */
export function FinalCta({ locale, title, text }: { locale: Locale; title: string; text: string }) {
  const c = COMMON[locale];
  return (
    <section className="px-5 py-20 sm:px-6 lg:py-24">
      <div className="glow mx-auto max-w-6xl rounded-3xl border border-white/10 bg-panel px-6 py-16 text-center sm:px-12">
        <h2 className="mx-auto max-w-3xl text-4xl font-bold tracking-tight text-balance sm:text-5xl">{title}</h2>
        <p className="mx-auto mt-5 max-w-xl text-lg text-white/65">{text}</p>
        <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row">
          <Link href={pathFor("scan", locale)} className={btn.primary}>
            {c.cta.scanLong} <ArrowRight />
          </Link>
          <Link href={pathFor("contact", locale)} className={btn.secondary}>
            {c.cta.talk}
          </Link>
        </div>
      </div>
    </section>
  );
}

