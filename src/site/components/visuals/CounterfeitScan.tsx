"use client";

import { HOME } from "../../content/home";
import type { Locale } from "../../i18n";
import { useInView, useStepper } from "./hooks";
import { ExampleTag, Mark, ProductArt, Status, surface } from "./parts";

const MARKETS = ["alibabadotcom", "etsy", "shopify", "wish", "vinted", "alibabadotcom"];
const TINTS = ["#e9e4da", "#e9e4da", "#e9e4da", "#e9e4da", "#efe9df", "#e9e4da"];

/** Your product photo next to marketplace listings: a scan passes, look-alikes and price outliers get flagged. */
export function CounterfeitScan({ locale }: { locale: Locale }) {
  const t = HOME[locale].stories;
  const c = t.counterfeit;
  const [ref, inView, seen] = useInView<HTMLDivElement>();
  const { i: cycle } = useStepper(1000, 14000, inView);

  return (
    <div ref={ref} className={`rounded-[20px] bg-panel p-4 sm:p-8 lg:rounded-[24px] ${seen ? "uf-on" : ""}`}>
      <div className="mb-4">
        <ExampleTag>{t.example}</ExampleTag>
      </div>
      <div className="grid gap-4 sm:grid-cols-[0.7fr_1.6fr] sm:items-start">
        <div className={`${surface} flex items-center gap-3 p-3 sm:block`}>
          <ProductArt className="aspect-square w-20 shrink-0 rounded-[8px] sm:w-full" />
          <div>
            <p className="text-[13px] font-[600] sm:mt-2.5">{c.original}</p>
            <p className="text-[12px] text-muted">{locale === "nl" ? "Adviesprijs € 119" : "RRP €119"}</p>
          </div>
        </div>
        <div key={cycle} className="relative grid grid-cols-2 gap-2.5 overflow-hidden rounded-[14px] sm:grid-cols-3">
          <span className="uf-sweep z-10" aria-hidden />
          {c.listings.map(([title, price, kind], n) => {
            const delay = { animationDelay: `${1400 + n * 160}ms` };
            const ring = kind === "suspect" ? "ring-alert/70" : kind === "reseller" ? "ring-brand/50" : "ring-transparent";
            return (
              <div key={title} className={`${surface} relative p-2`}>
                <span aria-hidden className={`uf-in pointer-events-none absolute inset-0 rounded-[14px] ring-2 ${ring}`} style={delay} />
                <div className="relative">
                  <ProductArt className={`aspect-[4/3] w-full rounded-[6px] ${kind === "clear" ? "opacity-60" : ""}`} tint={TINTS[n]} />
                  <span className="absolute top-1.5 left-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-white text-ink/80">
                    <Mark id={MARKETS[n] ?? ""} className="h-3 w-3" />
                  </span>
                </div>
                <p className="mt-1.5 truncate text-[11.5px] font-[560]">{title}</p>
                <p className={`text-[12px] font-[650] ${kind === "suspect" ? "text-alert" : ""}`}>{price}</p>
                <div className="uf-in mt-1 min-h-[2.1rem] space-y-0.5" style={delay}>
                  {kind === "suspect" && (
                    <>
                      <Status tone="alert" className="flex text-[11px]">
                        {c.tags.photo}
                      </Status>
                      <Status tone="alert" className="flex text-[11px]">
                        {c.tags.price}
                      </Status>
                    </>
                  )}
                  {kind === "reseller" && (
                    <Status tone="done" className="text-[11px] text-brand">
                      {c.tags.reseller}
                    </Status>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
