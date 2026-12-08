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
      <a href="#main" className="sr-only z-50 rounded-full bg-mint px-4 py-2 font-semibold text-ink focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        {locale === "nl" ? "Naar de inhoud" : "Skip to content"}
      </a>
      <header className="sticky top-0 z-40 border-b border-white/10 bg-ink/85 backdrop-blur">
        <div className={`${container} relative flex h-16 items-center`}>
          <Link href={pathFor("home", locale)} aria-label={t.homeLabel} className="shrink-0">
            <Logo className="text-xl sm:text-2xl" />
          </Link>
          <SiteNav locale={locale} solutionLabels={labels} />
        </div>
      </header>
      <div id="main" className="flex-1">
        {children}
      </div>
      <footer className="border-t border-white/10">
        <div className={`${container} grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_1fr_1fr]`}>
          <div>
            <Logo className="text-2xl" />
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-white/55">{t.footer.tagline}</p>
            <Link href={pathFor("scan", locale)} className="mt-5 inline-flex rounded-full bg-mint px-4 py-2 text-sm font-semibold text-ink hover:bg-white">
              {t.cta.scanLong}
            </Link>
          </div>
          <FooterCol title={t.footer.solutions} links={SOLUTION_KEYS.map((k) => [pathFor(`solution:${k}`, locale), SOLUTIONS[locale][k].label])} />
          <FooterCol
            title={t.footer.company}
            links={[
              [pathFor("about", locale), t.footer.about],
              [pathFor("contact", locale), t.footer.contact],
              ["/login", t.footer.login],
            ]}
          />
          <div>
            <FooterCol title={t.footer.legal} links={[[pathFor("privacy", locale), t.footer.privacy]]} />
            <ul className="mt-4 space-y-1.5 text-sm text-white/55">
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
        <div className="border-t border-white/10">
          <p className={`${container} py-5 text-xs leading-relaxed text-white/55`}>
            © {new Date().getFullYear()} {COMPANY.legalName ?? COMPANY.name}. {t.footer.trademarks}
          </p>
        </div>
      </footer>
    </div>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <p className="text-xs font-semibold tracking-[0.12em] text-white/55 uppercase">{title}</p>
      <ul className="mt-4 space-y-2.5 text-sm">
        {links.map(([href, label]) => (
          <li key={href}>
            <Link href={href} className="text-white/70 hover:text-white">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
