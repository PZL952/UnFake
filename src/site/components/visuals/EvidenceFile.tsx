"use client";

import { HOME } from "../../content/home";
import type { Locale } from "../../i18n";
import { Check } from "../icons";
import { useInView, useStepper } from "./hooks";
import { BrowserFrame, ExampleTag, ProductArt, Status, surface } from "./parts";

/** A case file filling up: capture, store, fingerprint, host, complaint, then "ready for your approval". */
export function EvidenceFile({ locale }: { locale: Locale }) {
  const t = HOME[locale].stories;
  const e = t.evidence;
  const [ref, inView, seen] = useInView<HTMLDivElement>();
  const { i: cycle } = useStepper(1000, 14000, inView);
  const domain = t.network.center;
  const d = (k: number) => ({ animationDelay: `${400 + k * 600}ms` });

  return (
    <div ref={ref} className={`rounded-[20px] bg-panel p-4 sm:p-8 lg:rounded-[24px] ${seen ? "uf-on" : ""}`}>
      <div className="mb-4">
        <ExampleTag>{t.example}</ExampleTag>
      </div>
      <div key={cycle} className="grid items-start gap-4 sm:grid-cols-[1fr_1.1fr]">
        <div className="relative">
          <BrowserFrame url={domain} warn>
            <div className="grid grid-cols-2 gap-2 p-3">
              <ProductArt className="aspect-square w-full rounded-[6px]" />
              <div className="space-y-1.5 pt-1" aria-hidden>
                <span className="block h-2 w-4/5 rounded-full bg-ink/15" />
                <span className="block h-2 w-2/5 rounded-full bg-alert/60" />
                <span className="mt-3 block h-5 w-full rounded-[5px] bg-ink" />
              </div>
            </div>
          </BrowserFrame>
          <span aria-hidden className="uf-in absolute inset-0 rounded-[14px] ring-2 ring-brand" style={d(0)} />
          <Status tone="done" className="uf-in absolute -bottom-3 left-3 rounded-full bg-white px-2.5 py-1 text-brand shadow-[0_0_0_1px_rgba(14,15,15,0.08)]" >
            {e.captured} · 08:42
          </Status>
        </div>
        <div className={`${surface} p-4`}>
          <p className="text-[12px] text-muted">
            {e.caseLabel} · {domain}
          </p>
          <ul className="mt-3 space-y-2">
            {e.items.map((item, k) => (
              <li key={item} className="uf-in flex items-center justify-between gap-3 text-[13.5px]" style={d(k)}>
                <span className="flex items-center gap-2.5">
                  <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-brand text-white">
                    <Check className="h-2.5 w-2.5" />
                  </span>
                  {item}
                </span>
                {k === 2 && <code className="truncate text-[11px] text-muted">4be17d0a…</code>}
              </li>
            ))}
          </ul>
          <div className="uf-in mt-4 flex flex-wrap items-center justify-between gap-2 rounded-[10px] bg-tint px-3 py-2.5" style={d(e.items.length)}>
            <Status tone="done" className="text-brand">
              {e.ready}
            </Status>
            <span className="rounded-[8px] bg-ink px-3 py-1.5 text-[12px] font-[580] whitespace-nowrap text-white">{HOME[locale].flow.vignettes.approveButton}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
