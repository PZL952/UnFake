import Image from "next/image";
import Link from "next/link";
import { COMMON } from "../content/common";
import { SOLUTION_HEADINGS, SOLUTIONS } from "../content/solutions";
import { anchorHref, type Locale, pathFor, type SolutionKey } from "../i18n";
import { Faqs } from "./Faqs";
import { FinalCta } from "./HomePage";
import { ArrowRight, Check, ICONS } from "./icons";
import { breadcrumbLd, faqLd, JsonLd } from "./JsonLd";
import { btn, container, h2, kicker } from "./styles";

/** Portal screenshot (fictitious demo data) that best fits each solution. */
const SHOT: Record<SolutionKey, "approval" | "evidence" | "report" | "overview"> = {
  fakeWebsites: "approval",
  counterfeits: "evidence",
  impersonation: "overview",
  advertising: "evidence",
  domains: "overview",
  marketplaces: "report",
};

export function SolutionPage({ k, locale }: { k: SolutionKey; locale: Locale }) {
  const s = SOLUTIONS[locale][k];
  const h = SOLUTION_HEADINGS[locale];
  const c = COMMON[locale];
  const self = pathFor(`solution:${k}`, locale);
  return (
    <main>
      <JsonLd data={breadcrumbLd([["Unfake", pathFor("home", locale)], [h.breadcrumb, anchorHref("solutions", locale)], [s.label, self]])} />
      <JsonLd data={faqLd(s.faqs)} />

      <section className="glow relative overflow-hidden border-b border-white/10">
        <div aria-hidden className="grid-bg absolute inset-0" />
        <div className={`${container} relative py-16 lg:py-24`}>
          <nav aria-label="Breadcrumb" className="text-sm text-white/55">
            <ol className="flex flex-wrap items-center gap-2">
              <li>
                <Link href={pathFor("home", locale)} className="hover:text-white">
                  Unfake
                </Link>
              </li>
              <li aria-hidden>/</li>
              <li>
                <Link href={anchorHref("solutions", locale)} className="hover:text-white">
                  {h.breadcrumb}
                </Link>
              </li>
              <li aria-hidden>/</li>
              <li aria-current="page" className="text-white/80">
                {s.label}
              </li>
            </ol>
          </nav>
          <div className="mt-10 grid items-center gap-12 lg:grid-cols-[1.15fr_0.85fr]">
            <div>
              <p className="inline-flex items-center gap-2.5 text-sm font-semibold tracking-[0.12em] text-mint uppercase">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-mint/10">{ICONS[k]}</span>
                {s.label}
              </p>
              <h1 className="mt-5 text-4xl leading-[1.08] font-bold tracking-tight text-balance sm:text-5xl lg:text-6xl">{s.title}</h1>
              <p className="mt-6 max-w-2xl text-lg leading-relaxed text-white/65">{s.intro}</p>
              <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                <Link href={pathFor("scan", locale)} className={btn.primary}>
                  {c.cta.scanLong} <ArrowRight />
                </Link>
                <Link href={anchorHref("how", locale)} className={btn.secondary}>
                  {c.cta.how}
                </Link>
              </div>
            </div>
            <figure className="hidden lg:block">
              <Image
                src={`/media/portal/${SHOT[k]}.webp`}
                alt=""
                width={1152}
                height={720}
                priority
                sizes="(min-width: 1024px) 440px, 0px"
                className="aspect-[16/10] w-full rounded-2xl border border-white/10 object-cover object-top shadow-2xl shadow-black/50"
              />
              <figcaption className="mt-3 text-center text-xs text-white/55">{h.shot}</figcaption>
            </figure>
          </div>
        </div>
      </section>

      <div className="light-zone">
        <section className={`${container} grid gap-12 py-20 lg:grid-cols-2 lg:gap-16 lg:py-24`}>
          <div>
            <p className={kicker}>{h.kicker}</p>
            <h2 className={h2}>{h.threat}</h2>
            <p className="mt-5 text-lg leading-relaxed text-white/70">{s.threat}</p>
          </div>
          <div>
            <h2 className="text-xl font-semibold">{h.impact}</h2>
            <ul className="mt-5 space-y-5">
              {s.impact.map(([title, text]) => (
                <li key={title} className="border-l-2 border-mint pl-4">
                  <h3 className="font-semibold">{title}</h3>
                  <p className="mt-1 leading-relaxed text-white/60">{text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="border-y border-white/10 bg-white/[0.03]">
          <div className={`${container} grid gap-6 py-20 md:grid-cols-3 lg:py-24`}>
            {(
              [
                [h.discover, s.discover, "1"],
                [h.handle, s.handle, "2"],
                [h.receive, s.receive, "3"],
              ] as const
            ).map(([title, items, n]) => (
              <div key={title} className="rounded-2xl border border-white/10 bg-panel p-7">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-mint text-sm font-bold text-ink">{n}</span>
                <h2 className="mt-5 text-xl font-semibold">{title}</h2>
                <ul className="mt-5 space-y-3 text-white/75">
                  {items.map((it) => (
                    <li key={it} className="flex gap-3 text-sm leading-relaxed">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-mint" />
                      {it}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section className={`${container} grid gap-10 py-20 lg:grid-cols-[0.7fr_1.3fr] lg:py-24`}>
          <h2 className={h2}>{h.faq}</h2>
          <Faqs items={s.faqs} />
        </section>

        <section className="border-t border-white/10">
          <div className={`${container} py-16`}>
            <h2 className="text-xl font-semibold">{h.related}</h2>
            <ul className="mt-6 grid gap-4 md:grid-cols-3">
              {s.related.map((r) => (
                <li key={r}>
                  <Link href={pathFor(`solution:${r}`, locale)} className="group flex h-full items-start gap-4 rounded-2xl border border-white/10 bg-panel p-5 transition hover:border-mint">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-mint/10 text-mint">{ICONS[r]}</span>
                    <span>
                      <span className="font-semibold">{SOLUTIONS[locale][r].label}</span>
                      <span className="mt-1 block text-sm leading-relaxed text-white/60">{SOLUTIONS[locale][r].intro.split(". ")[0]}.</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>

      <FinalCta locale={locale} title={h.cta} text={h.ctaLead} />
    </main>
  );
}
