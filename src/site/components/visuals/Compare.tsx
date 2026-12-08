"use client";

import type { ReactNode } from "react";
import { HOME } from "../../content/home";
import { VISUALS } from "../../content/visuals";
import type { Locale } from "../../i18n";
import { useInView, useStepper } from "./hooks";
import { BrowserFrame, ExampleTag, ProductArt, surface } from "./parts";

export type CompareVariant = "shop" | "social" | "ad";

/**
 * Official vs suspicious, side by side, with numbered markers on what gives the fake away.
 * The signal list and the markers are linked: hover or focus a signal (or let it cycle) to highlight its marker.
 */
export function Compare({ locale, variant }: { locale: Locale; variant: CompareVariant }) {
  const h = HOME[locale].stories;
  const v = VISUALS[locale];
  const d =
    variant === "shop"
      ? { official: h.webshop.official, fake: h.webshop.fake, signals: h.webshop.signals }
      : variant === "social"
        ? { official: v.social.official, fake: v.social.fake, signals: v.social.signals }
        : { official: v.ad.official, fake: v.ad.fake, signals: v.ad.signals };
  const [ref, inView] = useInView<HTMLDivElement>();
  const { i, set, setPaused } = useStepper(d.signals.length, 2600, inView);
  const M = (n: number, className = "") => <Marker n={n} active={n === i} className={className} />;
  const Mock = variant === "shop" ? ShopMock : variant === "social" ? SocialMock : AdMock;

  return (
    <div ref={ref} className="grid gap-6 lg:grid-cols-12 lg:gap-8">
      <ol className="border-t border-line lg:col-span-4" onMouseLeave={() => setPaused(false)}>
        {d.signals.map(([title, text], n) => (
          <li key={title} className="border-b border-line">
            <button
              type="button"
              onMouseEnter={() => {
                set(n);
                setPaused(true);
              }}
              onFocus={() => {
                set(n);
                setPaused(true);
              }}
              onClick={() => {
                set(n);
                setPaused(true);
              }}
              className="flex w-full gap-3.5 py-3.5 text-left focus-visible:outline-2 focus-visible:outline-brand"
            >
              <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-[600] transition-colors ${n === i ? "bg-alert text-white" : "bg-panel-2 text-muted"}`}>{n + 1}</span>
              <span>
                <span className={`block text-[16px] font-[560] transition-colors ${n === i ? "text-ink" : "text-ink/55"}`}>{title}</span>
                <span className="mt-0.5 block text-[14.5px] leading-relaxed text-muted">{text}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
      <div className="rounded-[20px] bg-panel p-4 sm:p-8 lg:col-span-8 lg:rounded-[24px]">
        <div className="mb-4 flex items-center justify-between">
          <ExampleTag>{v.example}</ExampleTag>
        </div>
        <div className="grid items-start gap-4 sm:grid-cols-[0.8fr_1fr]">
          <div className="hidden opacity-80 sm:block">
            <p className="mb-2 text-[12.5px] font-[540] text-muted">{d.official}</p>
            <Mock locale={locale} fake={false} M={M} />
          </div>
          <div>
            <p className="mb-2 text-[12.5px] font-[540] text-alert">{d.fake}</p>
            <Mock locale={locale} fake M={M} />
          </div>
        </div>
      </div>
    </div>
  );
}

function Marker({ n, active, className }: { n: number; active: boolean; className: string }) {
  return (
    <span
      aria-hidden
      className={`pointer-events-none absolute z-10 flex h-5 w-5 items-center justify-center rounded-full text-[10.5px] font-[650] transition-all duration-300 ${active ? "scale-110 bg-alert text-white shadow-[0_0_0_5px_rgba(200,85,61,0.18)]" : "bg-white text-alert ring-1 ring-alert/40"} ${className}`}
    >
      {n + 1}
    </span>
  );
}

type MockProps = { locale: Locale; fake: boolean; M: (n: number, className?: string) => ReactNode };

function ShopMock({ locale, fake, M }: MockProps) {
  const brand = locale === "nl" ? "JOUWMERK" : "YOURBRAND";
  const url = fake ? (locale === "nl" ? "jouwmerk-outlet.shop" : "yourbrand-outlet.shop") : locale === "nl" ? "jouwmerk.nl" : "yourbrand.com";
  return (
    <div className="relative">
      {fake && M(0, "top-1.5 right-2")}
      <BrowserFrame url={url} warn={fake}>
        <div className="relative px-3.5 pt-3 pb-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-[700] tracking-[0.14em]">{brand}</span>
            <span aria-hidden className="flex gap-1.5">
              {[0, 1, 2].map((k) => (
                <span key={k} className="h-1.5 w-5 rounded-full bg-ink/10" />
              ))}
            </span>
          </div>
          {fake && <div className="mt-2.5 rounded-[6px] bg-alert px-2 py-1 text-center text-[10.5px] font-[650] text-white">{locale === "nl" ? "−70% ALLEEN VANDAAG" : "−70% TODAY ONLY"}</div>}
          <div className="mt-2.5 grid grid-cols-[1fr_1fr] gap-3">
            <div className="relative">
              {fake && M(2, "-top-1.5 -left-1.5")}
              <ProductArt className="aspect-square w-full rounded-[8px]" />
            </div>
            <div className="relative flex flex-col">
              <span className="text-[11.5px] font-[600]">Tote bag</span>
              <span className="relative mt-1 inline-flex w-fit items-baseline gap-1.5">
                {fake && <span className="text-[10.5px] text-muted line-through">€119</span>}
                <span className={`text-[14px] font-[650] ${fake ? "text-alert" : ""}`}>{fake ? "€34" : "€119"}</span>
                {fake && M(1, "-top-2 -right-6")}
              </span>
              <span className="mt-auto h-6 rounded-[6px] bg-ink" aria-hidden />
              <span className="relative mt-2 inline-flex w-fit items-center gap-1 text-[10px] text-muted">
                <span aria-hidden className="h-2.5 w-2.5 rounded-full border border-current" />
                {locale === "nl" ? "Keurmerk" : "Trust mark"}
                {fake && M(3, "-top-2 -right-6")}
              </span>
            </div>
          </div>
          <div className="relative mt-3 border-t border-line pt-2 text-[10px] text-muted">
            {fake ? (locale === "nl" ? "Contact: alleen via formulier" : "Contact: form only") : locale === "nl" ? "KvK 12345678 · Herengracht 1, Amsterdam" : "Reg. no. 12345678 · 1 Example Street"}
            {fake && M(4, "-top-2 right-0")}
          </div>
        </div>
      </BrowserFrame>
    </div>
  );
}

function SocialMock({ locale, fake, M }: MockProps) {
  const t = VISUALS[locale].social;
  return (
    <div className={`${surface} relative p-3.5`}>
      <div className="flex items-center gap-3">
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[13px] font-[700] text-white ${fake ? "bg-[#3b3d3c]" : "bg-ink"}`}>u.</span>
        <div className="min-w-0">
          <p className="relative w-fit max-w-full pr-5 text-[13px] font-[620]">
            {fake ? t.handleFake : t.handleOfficial}
            {fake && M(0, "-top-1.5 right-[-6px]")}
          </p>
          <p className={`relative w-fit max-w-full pr-5 text-[11.5px] ${fake ? "text-alert" : "text-muted"}`}>
            {fake ? t.bioFake : t.bioOfficial}
            {fake && M(2, "-top-1 right-[-6px]")}
          </p>
        </div>
      </div>
      {fake && (
        <p className="relative mt-2 w-fit text-[11px] font-[540] text-alert underline">
          {t.link}
          {M(3, "-top-2 -right-6")}
        </p>
      )}
      <div className="relative mt-3 grid grid-cols-3 gap-1">
        {fake && M(1, "-top-2 -left-2")}
        {[0, 1, 2].map((k) => (
          <div key={k} className="relative">
            <ProductArt className="aspect-square w-full rounded-[4px]" tint={["#e9e4da", "#dfe6e1", "#e8e1e4"][k]} />
          </div>
        ))}
      </div>
      <span className="mt-3 flex h-7 items-center justify-center rounded-[8px] bg-panel text-[11.5px] font-[580]">{t.follow}</span>
    </div>
  );
}

function AdMock({ locale, fake, M }: MockProps) {
  const t = VISUALS[locale].ad;
  return (
    <div className={`${surface} relative overflow-hidden`}>
      <div className="relative flex items-center gap-2.5 px-3.5 py-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink text-[11px] font-[700] text-white">u.</span>
        <div className="min-w-0">
          <p className="truncate text-[12.5px] font-[620]">{fake ? t.advertiserFake : t.advertiserOfficial}</p>
          <p className="text-[10.5px] text-muted">{t.sponsored}</p>
        </div>
        {fake && M(0, "top-2 right-2")}
      </div>
      <p className={`relative px-3.5 pb-2.5 text-[12px] ${fake ? "font-[600]" : ""}`}>
        {fake ? t.textFake : t.textOfficial}
        {fake && M(2, "-top-1 right-2")}
      </p>
      <div className="relative">
        <ProductArt className="aspect-[16/10] w-full" />
        {fake && M(1, "top-2 left-2")}
      </div>
      <div className="relative flex items-center justify-between gap-2 bg-panel px-3.5 py-2.5">
        <span className={`truncate text-[11px] ${fake ? "font-[600] text-alert" : "text-muted"}`}>{fake ? t.urlFake : t.urlOfficial}</span>
        <span className="rounded-[6px] bg-white px-2.5 py-1 text-[11px] font-[580] ring-1 ring-line">{t.cta}</span>
        {fake && M(3, "-top-2.5 left-24")}
      </div>
    </div>
  );
}

