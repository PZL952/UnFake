import Link from "next/link";
import { Notice } from "@/components/ui";
import { COMPANY, ENTERPRISE, PLANS } from "@/lib/site";
import { submitLead } from "../actions";
import { COMMON } from "../content/common";
import { PAGES } from "../content/pages";
import { type Locale, pathFor } from "../i18n";
import { Check } from "./icons";
import { btn, container, kicker } from "./styles";

export type FormParams = { ok?: string; error?: string; plan?: string; website?: string; kind?: string };

const PLAN_NAMES: Record<string, string> = Object.fromEntries([...PLANS, ENTERPRISE].map((p) => [p.id, p.name]));

/** Shared lead form: free scan (default) or demo/contact. Posts to the existing scan-request backend. */
function LeadForm({ locale, kind, params }: { locale: Locale; kind: "scan" | "contact"; params: FormParams }) {
  const f = COMMON[locale].form;
  const planName = params.plan ? PLAN_NAMES[params.plan] : undefined;
  const field = "mt-1.5";
  // Only show our own messages: the error comes from the URL, so arbitrary text is never echoed.
  const known: string[] = Object.values(COMMON[locale].errors);
  const error = params.error && known.includes(params.error) ? params.error : undefined;
  return (
    <form action={submitLead} className="space-y-4 self-start rounded-3xl bg-white p-6 text-stone-900 shadow-2xl shadow-black/40 sm:p-8">
      {error && (
        <div role="alert">
          <Notice tone="red">{error}</Notice>
        </div>
      )}
      <input type="hidden" name="locale" value={locale} />
      {kind === "scan" ? (
        <input type="hidden" name="kind" value="scan" />
      ) : (
        <fieldset>
          <legend className="text-sm font-medium text-stone-700">{f.kind}</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {(
              [
                ["demo", f.kindDemo],
                ["contact", f.kindContact],
              ] as const
            ).map(([v, label]) => (
              <label key={v} className="flex cursor-pointer items-start gap-2 rounded-xl border border-stone-200 p-3 font-normal has-checked:border-brand has-checked:bg-emerald-50">
                <input type="radio" name="kind" value={v} defaultChecked={(params.kind ?? "demo") === v} className="mt-1" />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <label>
        {f.website}
        <input
          className={field}
          name="website"
          required
          maxLength={300}
          placeholder={f.websitePlaceholder}
          autoComplete="url"
          inputMode="url"
          defaultValue={params.website?.slice(0, 300)}
        />
      </label>
      <label>
        {f.company}
        <input className={field} name="company" required maxLength={200} autoComplete="organization" />
      </label>
      {kind === "contact" && (
        <label>
          {f.name} <span className="font-normal text-stone-500">{f.optional}</span>
          <input className={field} name="contact_name" maxLength={200} autoComplete="name" />
        </label>
      )}
      <label>
        {f.email}
        <input className={field} name="email" type="email" required maxLength={320} autoComplete="email" />
      </label>
      <label>
        {kind === "scan" ? f.message : f.contactMessage} {kind === "scan" && <span className="font-normal text-stone-500">{f.optional}</span>}
        <textarea className={field} name="message" rows={kind === "scan" ? 3 : 5} maxLength={2000} required={kind === "contact"} defaultValue={planName ? f.planInterest(planName) : ""} />
      </label>
      {/* Honeypot: hidden from people, filled in by bots. */}
      <div aria-hidden className="absolute -left-[9999px]">
        <label>
          {f.honeypot}
          <input name="hp" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <label className="flex items-start gap-2 font-normal">
        <input type="checkbox" name="consent" required className="mt-1" />
        <span>
          {f.consentBefore}{" "}
          <Link href={pathFor("privacy", locale)} className="text-brand underline underline-offset-2">
            {f.consentLink}
          </Link>
          .
        </span>
      </label>
      <button type="submit" className={`w-full ${btn.dark}`}>
        {kind === "scan" ? f.submitScan : f.submitContact}
      </button>
    </form>
  );
}

function Thanks({ locale, title, text }: { locale: Locale; title: string; text: string }) {
  return (
    <main className="glow">
      <div className="mx-auto max-w-xl px-5 py-24" role="status">
        <p className="grid h-12 w-12 place-items-center rounded-full bg-mint/15 text-mint">
          <Check className="h-6 w-6" />
        </p>
        <h1 className="mt-6 text-4xl font-bold tracking-tight">{title}</h1>
        <p className="mt-4 text-lg leading-relaxed text-white/65">{text}</p>
        <Link href={pathFor("home", locale)} className="link mt-8 inline-block">
          {PAGES[locale].scan.back}
        </Link>
      </div>
    </main>
  );
}

export function ScanPage({ locale, params }: { locale: Locale; params: FormParams }) {
  const t = PAGES[locale].scan;
  if (params.ok) return <Thanks locale={locale} title={t.okTitle} text={t.okText} />;
  return (
    <main className="glow">
      {/* Phones: intro, form, details. Desktop: intro and details left, form right. */}
      <div className={`${container} grid gap-x-12 gap-y-10 py-16 lg:grid-cols-[1fr_1.05fr] lg:py-24`}>
        <div>
          <p className={kicker}>{t.kicker}</p>
          <h1 className="mt-3 text-4xl font-bold tracking-tight text-balance sm:text-5xl">{t.title}</h1>
          <p className="mt-5 text-lg leading-relaxed text-white/65">{t.lead}</p>
        </div>
        <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <LeadForm locale={locale} kind="scan" params={params} />
        </div>
        <div>
          <ul className="space-y-3 text-white/80">
            {t.includes.map((x) => (
              <li key={x} className="flex gap-3">
                <Check className="mt-1 h-4 w-4 shrink-0 text-mint" />
                {x}
              </li>
            ))}
          </ul>
          <h2 className="mt-12 text-lg font-semibold">{t.after}</h2>
          <ol className="mt-4 space-y-3">
            {t.afterSteps.map((x, i) => (
              <li key={x} className="flex gap-3 text-white/70">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-white/20 text-xs font-semibold text-white/80">{i + 1}</span>
                {x}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </main>
  );
}

export function ContactPage({ locale, params }: { locale: Locale; params: FormParams }) {
  const t = PAGES[locale].contact;
  if (params.ok) return <Thanks locale={locale} title={t.okTitle} text={t.okText} />;
  return (
    <main className="glow">
      <div className={`${container} grid gap-12 py-16 lg:grid-cols-[1fr_1.05fr] lg:py-24`}>
        <div>
          <p className={kicker}>{t.kicker}</p>
          <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">{t.title}</h1>
          <p className="mt-5 text-lg leading-relaxed text-white/65">{t.lead}</p>
          {COMPANY.bookingUrl && (
            <div className="mt-10 rounded-2xl border border-white/10 bg-panel p-6">
              <p className="font-semibold">{t.booking}</p>
              <a href={COMPANY.bookingUrl} target="_blank" rel="noopener noreferrer" className={`mt-4 ${btn.secondary}`}>
                {t.bookingCta}
              </a>
            </div>
          )}
          {COMPANY.email && (
            <p className="mt-8 text-white/65">
              {t.emailLabel}{" "}
              <a className="link" href={`mailto:${COMPANY.email}`}>
                {COMPANY.email}
              </a>
            </p>
          )}
        </div>
        <LeadForm locale={locale} kind="contact" params={params} />
      </div>
    </main>
  );
}

export function AboutPage({ locale }: { locale: Locale }) {
  const t = PAGES[locale].about;
  const company: [string, string | null][] = [
    [t.companyName, COMPANY.legalName ?? COMPANY.name],
    [t.kvk, COMPANY.kvk],
    [t.email, COMPANY.email],
    [t.phone, COMPANY.phone],
  ];
  return (
    <main>
      <section className="glow border-b border-white/10">
        <div className={`${container} py-16 lg:py-24`}>
          <p className={kicker}>{t.kicker}</p>
          <h1 className="mt-3 text-5xl font-bold tracking-tight sm:text-6xl">
            {t.title.replace(/\.$/, "")}
            <span className="text-mint">.</span>
          </h1>
          <p className="mt-6 max-w-2xl text-xl leading-relaxed text-white/70">{t.lead}</p>
        </div>
      </section>
      <div className="light-zone">
        <section className={`${container} grid gap-10 py-20 lg:grid-cols-[0.7fr_1.3fr]`}>
          <h2 className="text-3xl font-bold tracking-tight">{t.storyTitle}</h2>
          <div className="space-y-5 text-lg leading-relaxed text-white/70">
            {t.story.map((p) => (
              <p key={p}>{p}</p>
            ))}
          </div>
        </section>
        <section className="border-y border-white/10 bg-white/[0.03]">
          <div className={`${container} py-20`}>
            <h2 className="text-3xl font-bold tracking-tight">{t.principlesTitle}</h2>
            <dl className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
              {t.principles.map(([title, text]) => (
                <div key={title} className="border-t-2 border-mint/60 pt-4">
                  <dt className="font-semibold">{title}</dt>
                  <dd className="mt-2 leading-relaxed text-white/60">{text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
        <section className={`${container} py-20`}>
          <h2 className="text-2xl font-bold tracking-tight">{t.companyTitle}</h2>
          <dl className="mt-6 max-w-xl divide-y divide-white/10 border-y border-white/10">
            {company
              .filter((r): r is [string, string] => Boolean(r[1]))
              .map(([k, v]) => (
                <div key={k} className="flex justify-between gap-6 py-3">
                  <dt className="text-white/55">{k}</dt>
                  <dd className="text-right font-medium">{v}</dd>
                </div>
              ))}
          </dl>
          <div className="mt-10 flex flex-col gap-3 sm:flex-row">
            <Link href={pathFor("scan", locale)} className={btn.primary}>
              {COMMON[locale].cta.scanLong}
            </Link>
            <Link href={pathFor("contact", locale)} className={btn.secondary}>
              {COMMON[locale].cta.talk}
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}

export function PrivacyPage({ locale }: { locale: Locale }) {
  const t = PAGES[locale].privacy;
  const who = [COMPANY.legalName ?? COMPANY.name, COMPANY.kvk && `KvK ${COMPANY.kvk}`].filter(Boolean).join(", ");
  return (
    <main className="mx-auto max-w-2xl space-y-6 px-5 py-16 leading-relaxed text-white/70 [&_h2]:mt-10 [&_h2]:text-xl [&_h2]:text-white">
      <h1 className="text-4xl font-bold tracking-tight text-white">{t.title}</h1>
      <p>
        {t.controller(who)}
        {COMPANY.email && (
          <>
            {" "}
            {t.questions}{" "}
            <a className="link" href={`mailto:${COMPANY.email}`}>
              {COMPANY.email}
            </a>
            .
          </>
        )}
      </p>
      {t.sections.map(([h, p]) => (
        <section key={h}>
          <h2>{h}</h2>
          <p className="mt-2">{p}</p>
        </section>
      ))}
    </main>
  );
}
