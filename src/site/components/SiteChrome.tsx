import Link from "next/link";
import { Logo } from "@/components/Logo";
import { COMPANY } from "@/lib/site";
import { COMMON } from "../content/common";
import { SOLUTIONS } from "../content/solutions";
import { type Locale, pathFor, SOLUTION_KEYS } from "../i18n";
import { SiteNav } from "./SiteNav";
import { container } from "./styles";

/** Header, footer and skip link shared by the Dutch and English site. */
export function SiteChrome({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  const t = COMMON[locale];
  const solutions = Object.fromEntries(SOLUTION_KEYS.map((k) => [k, { label: SOLUTIONS[locale][k].label, text: `${SOLUTIONS[locale][k].intro.split(". ")[0]}.` }]));
  return (
    <div className="site flex min-h-screen flex-col">
      <a href="#main" className="sr-only z-50 rounded-[12px] bg-ink px-4 py-2 font-medium text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        {locale === "nl" ? "Naar de inhoud" : "Skip to content"}
      </a>
      <header className="sticky top-0 z-40 border-b border-line bg-white/95 backdrop-blur-sm">
        <div className={`${container} relative flex h-16 items-center`}>
          <Link href={pathFor("home", locale)} aria-label={t.homeLabel} className="shrink-0">
            <Logo tone="dark" className="text-[1.375rem] tracking-[-0.035em] sm:text-[1.5rem]" />
          </Link>
          <SiteNav locale={locale} solutions={solutions} />
        </div>
      </header>
      <div id="main" className="flex-1">
        {children}
      </div>
      <footer className="overflow-hidden bg-panel">
        <div className={`${container} grid gap-x-8 gap-y-12 pt-20 pb-14 lg:grid-cols-12`}>
          <div className="lg:col-span-4">
            <Logo tone="dark" className="text-[1.75rem] tracking-[-0.035em]" />
            <p className="mt-4 max-w-xs text-[15px] leading-relaxed text-muted">{t.footer.tagline}</p>
            <p className="mt-6 text-[19px] font-[540] tracking-[-0.02em]">Protect what&apos;s real.</p>
          </div>
          <FooterCol
            className="lg:col-span-3 lg:col-start-6"
            title={t.footer.solutions}
            links={SOLUTION_KEYS.map((k) => [pathFor(`solution:${k}`, locale), SOLUTIONS[locale][k].label])}
          />
          <FooterCol
            className="lg:col-span-2"
            title={t.footer.company}
            links={[
              [pathFor("about", locale), t.footer.about],
              [pathFor("contact", locale), t.footer.contact],
              [pathFor("scan", locale), t.cta.scan],
              ["/login", t.footer.login],
            ]}
          />
          <div className="lg:col-span-2">
            <FooterCol title={t.footer.legal} links={[[pathFor("privacy", locale), t.footer.privacy]]} />
            <ul className="mt-4 space-y-2 text-[14.5px] text-muted">
              <li>{COMPANY.legalName ?? COMPANY.name}</li>
              {COMPANY.kvk && (
                <li>
                  {t.footer.kvk} {COMPANY.kvk}
                </li>
              )}
              {COMPANY.email && (
                <li>
                  <a className="hover:text-ink" href={`mailto:${COMPANY.email}`}>
                    {COMPANY.email}
                  </a>
                </li>
              )}
            </ul>
          </div>
        </div>
        <div className={`${container} border-t border-[#e1e3e1] py-6`}>
          <p className="text-[13px] leading-relaxed text-muted">
            © {new Date().getFullYear()} {COMPANY.legalName ?? COMPANY.name}. {t.footer.trademarks}
          </p>
        </div>
        <p
          aria-hidden
          className="-mb-[0.24em] text-center text-[27vw] leading-[0.8] font-[640] tracking-[-0.06em] text-[#e3e6e3] select-none xl:text-[22rem]"
        >
          unfake<span className="text-[#cfe5d8]">.</span>
        </p>
      </footer>
    </div>
  );
}

function FooterCol({ title, links, className = "" }: { title: string; links: [string, string][]; className?: string }) {
  return (
    <div className={className}>
      <p className="text-[14px] font-[580]">{title}</p>
      <ul className="mt-4 space-y-2.5 text-[14.5px]">
        {links.map(([href, label]) => (
          <li key={href}>
            <Link href={href} className="text-muted transition-colors hover:text-ink">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
