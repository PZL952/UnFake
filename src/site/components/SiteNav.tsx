"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { COMMON } from "../content/common";
import { anchorHref, LANG_COOKIE, type Locale, pageForPath, pathFor, SOLUTION_KEYS } from "../i18n";
import { ChevronDown } from "./icons";
import { btn } from "./styles";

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
    <nav className="flex items-center gap-1.5 text-[14px] font-[520]" aria-label="Language / Taal">
      {(["nl", "en"] as const).map((l, i) => {
        const href = page ? pathFor(page.key, l) : pathFor("home", l);
        const active = l === locale;
        return (
          <span key={l} className="flex items-center gap-1.5">
            {i > 0 && (
              <span aria-hidden className="text-ink/25">
                /
              </span>
            )}
            <a
              href={href}
              hrefLang={l}
              lang={l}
              aria-current={active ? "true" : undefined}
              aria-label={COMMON[l].langName}
              onClick={() => remember(l)}
              className={`uppercase ${active ? "text-ink" : "text-muted/70 hover:text-ink"}`}
            >
              {l}
            </a>
          </span>
        );
      })}
    </nav>
  );
}

export function SiteNav({ locale, solutions }: { locale: Locale; solutions: Record<string, { label: string; text: string }> }) {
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
  const items = SOLUTION_KEYS.map((k) => ({ k, href: pathFor(`solution:${k}`, locale), ...(solutions[k] ?? { label: k, text: "" }) }));
  const linkCls = "rounded-full px-3 py-2 text-[15px] text-ink/75 transition-colors hover:text-ink";
  return (
    <>
      <nav aria-label={locale === "nl" ? "Hoofdmenu" : "Main menu"} className="ml-8 hidden items-center lg:flex">
        <div ref={menuRef} className="relative">
          <button type="button" aria-expanded={menu} aria-controls="solutions-menu" onClick={() => setMenu((o) => !o)} className={`${linkCls} inline-flex items-center gap-1 aria-expanded:text-ink`}>
            {t.nav.solutions} <ChevronDown className={`h-3.5 w-3.5 transition-transform ${menu ? "rotate-180" : ""}`} />
          </button>
          {menu && (
            <div id="solutions-menu" className="absolute top-full left-0 mt-3 w-[40rem] rounded-[16px] bg-white p-3 shadow-[0_0_0_1px_rgba(14,15,15,0.08),0_24px_48px_-28px_rgba(14,15,15,0.35)]">
              <ul className="grid grid-cols-2 gap-1">
                {items.map((it) => (
                  <li key={it.k}>
                    <Link href={it.href} className="block rounded-[12px] px-4 py-3 transition-colors hover:bg-panel">
                      <span className="block text-[15px] font-[560]">{it.label}</span>
                      <span className="mt-0.5 line-clamp-2 block text-[13.5px] leading-snug text-muted">{it.text}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        {links.map(([href, label]) => (
          <Link key={href} href={href} className={linkCls}>
            {label}
          </Link>
        ))}
      </nav>
      <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-5">
        <Link href="/login" className="hidden text-[15px] text-ink/75 hover:text-ink lg:inline">
          {t.nav.login}
        </Link>
        <div className="hidden sm:block">
          <LangSwitch locale={locale} />
        </div>
        <Link href={pathFor("scan", locale)} className={`${btn.nav} shrink-0 px-3.5 sm:px-4`}>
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
            className="-mr-1.5 grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink hover:bg-panel"
          >
            <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
              {mobile ? <path d="M6 6l12 12M18 6 6 18" /> : <path d="M4 8h16M4 16h16" />}
            </svg>
          </button>
          {mobile && (
            <nav
              id="mobile-menu"
              aria-label={locale === "nl" ? "Mobiel menu" : "Mobile menu"}
              className="absolute inset-x-0 top-full max-h-[calc(100vh-4rem)] overflow-y-auto border-b border-line bg-white px-5 pt-4 pb-8 sm:px-8"
            >
              <p className="pb-1 text-[13.5px] text-muted">{t.nav.solutions}</p>
              <ul className="divide-y divide-line border-b border-line">
                {items.map((it) => (
                  <li key={it.k}>
                    <Link href={it.href} className="block py-3 text-[17px] font-[520]">
                      {it.label}
                    </Link>
                  </li>
                ))}
              </ul>
              <ul className="mt-6 divide-y divide-line border-y border-line">
                {[...links, ["/login", t.nav.login] as [string, string]].map(([href, label]) => (
                  <li key={href}>
                    <Link href={href} onClick={closeMobile} className="block py-3 text-[17px]">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
                <LangSwitch locale={locale} />
                <Link href={pathFor("scan", locale)} className={btn.primary}>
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
