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
  const labels = Object.fromEntries(SOLUTION_KEYS.map((k) => [k, SOLUTIONS[locale][k].label]));
  return (
    <div className="site flex min-h-screen flex-col">
      <a href="#main" className="sr-only z-50 rounded-[5px] bg-charcoal px-4 py-2 font-medium text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        {locale === "nl" ? "Naar de inhoud" : "Skip to content"}
      </a>
      <header className="sticky top-0 z-40 border-b border-line bg-paper/95 backdrop-blur-sm">
        <div className={`${container} relative flex h-16 items-center`}>
          <Link href={pathFor("home", locale)} aria-label={t.homeLabel} className="shrink-0">
            <Logo tone="dark" className="text-[1.375rem] tracking-[-0.03em] sm:text-2xl" />
          </Link>
          <SiteNav locale={locale} solutionLabels={labels} />
        </div>
      </header>
      <div id="main" className="flex-1">
        {children}
      </div>
      <footer className="bg-charcoal text-white">
        <div className={`${container} grid gap-x-8 gap-y-12 pt-20 pb-16 lg:grid-cols-12`}>
          <div className="lg:col-span-5">
            <Logo className="text-3xl tracking-[-0.03em]" />
            <p className="mt-4 max-w-sm leading-relaxed text-white/60">{t.footer.tagline}</p>
            <p className="display mt-10 text-2xl text-white/90">Protect what&apos;s real.</p>
          </div>
          <FooterCol
            className="lg:col-span-3"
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
            <ul className="mt-4 space-y-1.5 text-sm text-white/60">
              <li>{COMPANY.legalName ?? COMPANY.name}</li>
              {COMPANY.kvk && (
                <li>
                  {t.footer.kvk} {COMPANY.kvk}
                </li>
              )}
              {COMPANY.email && (
                <li>
                  <a className="hover:text-white" href={`mailto:${COMPANY.email}`}>
                    {COMPANY.email}
                  </a>
                </li>
              )}
            </ul>
          </div>
        </div>
        <div className="border-t border-white/12">
          <p className={`${container} fmono py-6 text-xs leading-relaxed text-white/50`}>
            © {new Date().getFullYear()} {COMPANY.legalName ?? COMPANY.name}. {t.footer.trademarks}
          </p>
        </div>
      </footer>
    </div>
  );
}

function FooterCol({ title, links, className = "" }: { title: string; links: [string, string][]; className?: string }) {
  return (
    <div className={className}>
      <p className="fmono text-xs text-white/50">{title}</p>
      <ul className="mt-4 space-y-2.5 text-[15px]">
        {links.map(([href, label]) => (
          <li key={href}>
            <Link href={href} className="text-white/80 hover:text-white">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
