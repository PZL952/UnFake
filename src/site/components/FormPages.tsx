import Link from "next/link";
import { Notice } from "@/components/ui";
import { COMPANY, ENTERPRISE, PLANS } from "@/lib/site";
import { submitLead } from "../actions";
import { COMMON } from "../content/common";
import { PAGES } from "../content/pages";
import { type Locale, pathFor } from "../i18n";
import { Section } from "./Section";
import { btn, container, grid12, lead, note } from "./styles";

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
    <form action={submitLead} className="space-y-5 self-start border border-line bg-white p-6 sm:p-8 [&_input:not([type=checkbox]):not([type=radio])]:rounded-[5px] [&_input:not([type=checkbox]):not([type=radio])]:px-3.5 [&_input:not([type=checkbox]):not([type=radio])]:py-2.5 [&_input:not([type=checkbox]):not([type=radio])]:text-base [&_input:not([type=checkbox]):not([type=radio])]:shadow-none [&_label]:text-charcoal [&_textarea]:rounded-[5px] [&_textarea]:text-base [&_textarea]:shadow-none">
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
              <label key={v} className="flex cursor-pointer items-start gap-2 rounded-[5px] border border-line p-3 font-normal has-checked:border-charcoal">
                <input type="radio" name="kind" value={v} defaultChecked={(params.kind ?? "demo") === v} className="mt-1 h-4 w-4 shrink-0 accent-brand" />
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
        <input type="checkbox" name="consent" required className="mt-1 h-4 w-4 shrink-0 accent-brand" />
        <span>
          {f.consentBefore}{" "}
          <Link href={pathFor("privacy", locale)} className="text-brand underline underline-offset-2">
            {f.consentLink}
          </Link>
          .
        </span>
      </label>
      <button type="submit" className={`w-full ${btn.primary}`}>
        {kind === "scan" ? f.submitScan : f.submitContact}
      </button>
    </form>
  );
}

function Thanks({ locale, title, text }: { locale: Locale; title: string; text: string }) {
  return (
    <main>
      <div className={`${container} py-24 lg:py-36`} role="status">
        <div className="max-w-2xl">
          <p className={note}>
            <span className="text-brand">✓</span> {locale === "nl" ? "Ontvangen" : "Received"}
          </p>
          <h1 className="display mt-6 text-[2.5rem] sm:text-[3.5rem]">{title}</h1>
          <p className={`${lead} mt-6`}>{text}</p>
          <Link href={pathFor("home", locale)} className={`${btn.text} mt-10`}>
            {PAGES[locale].scan.back}
          </Link>
        </div>
      </div>
    </main>
  );
}

export function ScanPage({ locale, params }: { locale: Locale; params: FormParams }) {
  const t = PAGES[locale].scan;
  if (params.ok) return <Thanks locale={locale} title={t.okTitle} text={t.okText} />;
  return (
    <main>
      {/* Phones: intro, form, details. Desktop: intro and details left, form right. */}
      <div className={`${container} ${grid12} gap-y-12 py-16 lg:py-24`}>
        <div className="lg:col-span-5">
          <p className={note}>{t.kicker}</p>
          <h1 className="display mt-5 text-[2.5rem] sm:text-[3.5rem]">{t.title}</h1>
          <p className={`${lead} mt-6`}>{t.lead}</p>
        </div>
        <div className="lg:col-span-6 lg:col-start-7 lg:row-span-2 lg:row-start-1">
          <LeadForm locale={locale} kind="scan" params={params} />
        </div>
        <div className="lg:col-span-5">
          <ul className="border-t border-line">
            {t.includes.map((x) => (
              <li key={x} className="border-b border-line py-3">
                {x}
              </li>
            ))}
          </ul>
          <h2 className="fmono mt-12 text-[13px] text-muted">{t.after}</h2>
          <ol className="mt-4 border-t border-line">
            {t.afterSteps.map((x, i) => (
              <li key={x} className="flex gap-4 border-b border-line py-3 text-charcoal/80">
                <span className="fmono w-6 shrink-0 pt-0.5 text-[13px] text-muted">{String(i + 1).padStart(2, "0")}</span>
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
    <main>
      <div className={`${container} ${grid12} gap-y-12 py-16 lg:py-24`}>
        <div className="lg:col-span-5">
          <p className={note}>{t.kicker}</p>
          <h1 className="display mt-5 text-[2.5rem] sm:text-[3.5rem]">{t.title}</h1>
          <p className={`${lead} mt-6`}>{t.lead}</p>
          {COMPANY.bookingUrl && (
            <div className="mt-10 border-t border-line pt-6">
              <p className="font-medium">{t.booking}</p>
              <a href={COMPANY.bookingUrl} target="_blank" rel="noopener noreferrer" className={`mt-4 ${btn.secondary}`}>
                {t.bookingCta}
              </a>
            </div>
          )}
          {COMPANY.email && (
            <p className="mt-8 border-t border-line pt-6 text-muted">
              {t.emailLabel}{" "}
              <a className="link" href={`mailto:${COMPANY.email}`}>
                {COMPANY.email}
              </a>
            </p>
          )}
        </div>
        <div className="lg:col-span-6 lg:col-start-7">
          <LeadForm locale={locale} kind="contact" params={params} />
        </div>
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
      <section>
        <div className={`${container} ${grid12} gap-y-8 pt-16 pb-20 lg:pt-28 lg:pb-28`}>
          <div className="lg:col-span-8">
            <p className={note}>{t.kicker}</p>
            <h1 className="display mt-5 text-[3rem] sm:text-[4.5rem] lg:text-[5.5rem]">{t.title}</h1>
          </div>
          <p className="text-xl leading-[1.55] text-charcoal/80 lg:col-span-7 lg:col-start-6">{t.lead}</p>
        </div>
      </section>
      <Section index="01" label={t.kicker} title={t.storyTitle}>
        <div className="space-y-5 text-lg leading-[1.65] text-charcoal/85">
          {t.story.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </div>
      </Section>
      <Section index="02" label={t.kicker} title={t.principlesTitle} tone="white">
        <dl className="grid gap-x-10 sm:grid-cols-2">
          {t.principles.map(([title, text]) => (
            <div key={title} className="border-t border-line py-5">
              <dt className="font-medium">{title}</dt>
              <dd className="mt-1.5 leading-relaxed text-muted">{text}</dd>
            </div>
          ))}
        </dl>
      </Section>
      <Section index="03" label={t.kicker} title={t.companyTitle}>
        <dl className="border-t border-line">
          {company
            .filter((r): r is [string, string] => Boolean(r[1]))
            .map(([k, v]) => (
              <div key={k} className="flex justify-between gap-6 border-b border-line py-3">
                <dt className="text-muted">{k}</dt>
                <dd className="text-right font-medium">{v}</dd>
              </div>
            ))}
        </dl>
        <div className="mt-10 flex flex-wrap gap-3">
          <Link href={pathFor("scan", locale)} className={btn.primary}>
            {COMMON[locale].cta.scanLong}
          </Link>
          <Link href={pathFor("contact", locale)} className={btn.secondary}>
            {COMMON[locale].cta.talk}
          </Link>
        </div>
      </Section>
    </main>
  );
}

export function PrivacyPage({ locale }: { locale: Locale }) {
  const t = PAGES[locale].privacy;
  const who = [COMPANY.legalName ?? COMPANY.name, COMPANY.kvk && `KvK ${COMPANY.kvk}`].filter(Boolean).join(", ");
  return (
    <main className="mx-auto max-w-2xl space-y-6 px-5 py-16 leading-relaxed text-charcoal/80 lg:py-24 [&_h2]:mt-12 [&_h2]:font-medium [&_h2]:text-2xl [&_h2]:text-charcoal">
      <h1 className="display text-[2.5rem] text-charcoal sm:text-[3.5rem]">{t.title}</h1>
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
