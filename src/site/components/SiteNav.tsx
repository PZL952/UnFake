"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { COMMON } from "../content/common";
import { anchorHref, LANG_COOKIE, type Locale, pageForPath, pathFor, SOLUTION_KEYS } from "../i18n";
import { ChevronDown, ICONS } from "./icons";

/** Close a popup on Escape and on clicks outside `ref`. */
function useDismiss(open: boolean, close: () => void, ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    const onClick = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && close();
    document.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("click", onClick);
    };
  }, [open, close, ref]);
}

/** NL / EN switcher: links to the same page in the other language and remembers the choice (no automatic redirects). */
export function LangSwitch({ locale }: { locale: Locale }) {
  const path = usePathname() ?? "/";
  const page = pageForPath(path);
  const remember = (l: Locale) => {
    // biome-ignore lint/suspicious/noDocumentCookie: a functional, first-party preference cookie is all this needs.
    document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
  };
  return (
    <nav className="flex items-center rounded-full border border-white/15 p-0.5 text-xs font-semibold" aria-label="Language / Taal">
      {(["nl", "en"] as const).map((l) => {
        const href = page ? pathFor(page.key, l) : pathFor("home", l);
        const active = l === locale;
        return (
          <a
            key={l}
            href={href}
            hrefLang={l}
            lang={l}
            aria-current={active ? "true" : undefined}
            aria-label={COMMON[l].langName}
            onClick={() => remember(l)}
            className={`rounded-full px-2.5 py-1 uppercase transition ${active ? "bg-white text-ink" : "text-white/60 hover:text-white"}`}
          >
            {l}
          </a>
        );
      })}
    </nav>
  );
}

export function SiteNav({ locale, solutionLabels }: { locale: Locale; solutionLabels: Record<string, string> }) {
  const t = COMMON[locale];
  const [menu, setMenu] = useState(false);
  const [mobile, setMobile] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const mobileRef = useRef<HTMLDivElement>(null);
  const closeMenu = () => setMenu(false);
  const closeMobile = () => setMobile(false);
  useDismiss(menu, closeMenu, menuRef);
  useDismiss(mobile, closeMobile, mobileRef);
  const path = usePathname();
  // biome-ignore lint/correctness/useExhaustiveDependencies: close menus when the route changes.
  useEffect(() => {
    setMenu(false);
    setMobile(false);
  }, [path]);

  const links: [string, string][] = [
    [anchorHref("coverage", locale), t.nav.coverage],
    [anchorHref("how", locale), t.nav.how],
    [anchorHref("pricing", locale), t.nav.pricing],
    [pathFor("about", locale), t.nav.about],
  ];
  const solutions = SOLUTION_KEYS.map((k) => [pathFor(`solution:${k}`, locale), solutionLabels[k] ?? k, k] as const);

  return (
    <>
      <nav aria-label={locale === "nl" ? "Hoofdmenu" : "Main menu"} className="ml-6 hidden items-center gap-1 text-sm text-white/70 lg:flex">
        <div ref={menuRef} className="relative">
          <button
            type="button"
            aria-expanded={menu}
            aria-controls="solutions-menu"
            onClick={() => setMenu((o) => !o)}
            className="inline-flex items-center gap-1 rounded-full px-3 py-2 hover:text-white aria-expanded:text-white"
          >
            {t.nav.solutions} <ChevronDown className={`h-3.5 w-3.5 transition ${menu ? "rotate-180" : ""}`} />
          </button>
          {menu && (
            <div id="solutions-menu" className="absolute top-full left-0 mt-2 w-[34rem] rounded-2xl border border-white/10 bg-[#121815] p-3 shadow-2xl shadow-black/60">
              <p className="px-3 pt-1 pb-2 text-xs font-semibold tracking-[0.12em] text-white/55 uppercase">{t.nav.solutionsIntro}</p>
              <ul className="grid grid-cols-2 gap-1">
                {solutions.map(([href, label, k]) => (
                  <li key={k}>
                    <Link href={href} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-white/80 hover:bg-white/5 hover:text-white">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-mint/10 text-mint">{ICONS[k]}</span>
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        {links.map(([href, label]) => (
          <Link key={href} href={href} className="rounded-full px-3 py-2 hover:text-white">
            {label}
          </Link>
        ))}
      </nav>
      <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
        <Link href="/login" className="hidden text-sm text-white/70 hover:text-white lg:inline">
          {t.nav.login}
        </Link>
        <div className="hidden sm:block">
          <LangSwitch locale={locale} />
        </div>
        <Link href={pathFor("scan", locale)} className="shrink-0 rounded-full bg-mint px-3.5 py-2 text-sm font-semibold whitespace-nowrap text-ink transition hover:bg-white sm:px-4">
          <span className="sm:hidden">{t.cta.scanShort}</span>
          <span className="hidden sm:inline">{t.cta.scan}</span>
        </Link>
        <div ref={mobileRef} className="lg:hidden">
          <button
            type="button"
            aria-expanded={mobile}
            aria-controls="mobile-menu"
            aria-label={mobile ? t.nav.menuClose : t.nav.menuOpen}
            onClick={() => setMobile((o) => !o)}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-white/15 text-white"
          >
            <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              {mobile ? <path d="M6 6l12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
          {mobile && (
            <nav id="mobile-menu" aria-label={locale === "nl" ? "Mobiel menu" : "Mobile menu"} className="absolute inset-x-0 top-full max-h-[calc(100vh-4rem)] overflow-y-auto border-b border-white/10 bg-ink px-5 pt-3 pb-6">
              <p className="pt-2 pb-1 text-xs font-semibold tracking-[0.12em] text-white/55 uppercase">{t.nav.solutions}</p>
              <ul className="grid gap-x-4 sm:grid-cols-2">
                {solutions.map(([href, label, k]) => (
                  <li key={k}>
                    <Link href={href} className="flex items-center gap-3 py-2.5 text-white/85 hover:text-white">
                      <span className="text-mint">{ICONS[k]}</span>
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
              <ul className="mt-3 divide-y divide-white/10 border-t border-white/10">
                {[...links, ["/login", t.nav.login] as [string, string]].map(([href, label]) => (
                  <li key={href}>
                    <Link href={href} onClick={closeMobile} className="block py-3.5 text-base text-white/85 hover:text-white">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex items-center justify-between gap-4">
                <LangSwitch locale={locale} />
                <Link href={pathFor("scan", locale)} className="rounded-full bg-mint px-5 py-2.5 text-sm font-semibold text-ink">
                  {t.cta.scanLong}
                </Link>
              </div>
            </nav>
          )}
        </div>
      </div>
    </>
  );
}
