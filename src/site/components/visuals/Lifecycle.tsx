"use client";

import { HOME } from "../../content/home";
import type { Locale } from "../../i18n";
import { Check } from "../icons";
import { useInView, useStepper } from "./hooks";
import { BrowserFrame, Mark, Status, surface } from "./parts";

const STEP_MS = 4200;
type V = (typeof HOME)["nl"]["flow"]["vignettes"];

/**
 * The managed-service loop: Monitor → Detect → Investigate → Approve → Enforce → Verify → Monitor again.
 * Steps advance on their own while on screen; clicking a step stops the timer so the visitor is in control.
 */
export function Lifecycle({ locale }: { locale: Locale }) {
  const t = HOME[locale].flow;
  const [ref, inView, seen] = useInView<HTMLDivElement>();
  const { i, set, paused, setPaused, reduced } = useStepper(t.steps.length, STEP_MS, inView);
  const step = t.steps[i] ?? (t.steps[0] as (typeof t.steps)[number]);

  return (
    <div ref={ref} className={`grid gap-8 lg:grid-cols-12 lg:gap-x-8 ${seen ? "uf-on" : ""}`}>
      <div className="order-2 lg:order-1 lg:col-span-5">
        <ol className="border-t border-line">
          {t.steps.map((s, k) => {
            const active = k === i;
            return (
              <li key={s.key} className="border-b border-line">
                <button
                  type="button"
                  aria-current={active ? "step" : undefined}
                  onClick={() => {
                    set(k);
                    setPaused(true);
                  }}
                  className="group flex w-full items-baseline gap-4 py-4 text-left focus-visible:outline-2 focus-visible:outline-brand"
                >
                  <span className={`w-6 shrink-0 text-[13px] tabular-nums ${active ? "text-ink" : "text-muted"}`}>{String(k + 1).padStart(2, "0")}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className={`text-[19px] font-[540] tracking-[-0.015em] transition-colors ${active ? "text-ink" : "text-ink/45 group-hover:text-ink/80"}`}>{s.title}</span>
                      <span className={`text-[12.5px] ${active ? "text-muted" : "text-transparent"}`}>{s.who}</span>
                    </span>
                    <span className={`grid transition-[grid-template-rows] duration-300 ${active ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
                      <span className="overflow-hidden">
                        <span className="block pt-1.5 text-[15px] leading-relaxed text-muted">{s.text}</span>
                      </span>
                    </span>
                  </span>
                </button>
                {active && !paused && !reduced && (
                  <span aria-hidden className="block h-px bg-line">
                    <span key={i} className="uf-bar block h-px bg-ink" style={{ ["--dur" as string]: `${STEP_MS}ms` }} />
                  </span>
                )}
              </li>
            );
          })}
        </ol>
        <p className="mt-5 text-[13.5px] leading-[1.45] text-muted">{t.note}</p>
      </div>

      <div className="order-1 lg:order-2 lg:col-span-7">
        <div className="relative flex min-h-[340px] items-center justify-center overflow-hidden rounded-[20px] bg-white p-5 shadow-[0_0_0_1px_rgba(14,15,15,0.06)] sm:min-h-[420px] sm:p-10 lg:sticky lg:top-24 lg:rounded-[24px]">
          <p className="absolute top-4 left-5 text-[12.5px] text-muted sm:top-6 sm:left-8">
            {t.stepLabel} {i + 1}/{t.steps.length} · {step.title}
          </p>
          <div key={step.key} className="uf-in w-full max-w-[440px]">
            <Vignette k={step.key} v={t.vignettes} />
          </div>
        </div>
      </div>
    </div>
  );
}

function Vignette({ k, v }: { k: string; v: V }) {
  switch (k) {
    case "monitor":
      return (
        <div className={`${surface} relative overflow-hidden p-4`}>
          <span className="uf-sweep" aria-hidden />
          <div className="relative grid grid-cols-2 gap-2 sm:grid-cols-3">
            {v.scanned.map((s, n) => (
              <div key={s} className="uf-in rounded-[10px] bg-panel px-3 py-3 text-[13px] font-[520]" style={{ animationDelay: `${n * 90}ms` }}>
                {s}
              </div>
            ))}
          </div>
          <Status tone="done" className="relative mt-4 text-brand">
            {v.scanning}
          </Status>
        </div>
      );
    case "detect":
      return (
        <ul className={`${surface} p-2`}>
          {v.results.map(([name, level], n) => {
            const hot = n === 0;
            const tone = n === 0 ? "alert" : n === 3 ? "progress" : "done";
            return (
              <li key={name} className={`uf-in flex items-center justify-between gap-3 rounded-[10px] px-3 py-3 ${hot ? "bg-alert-soft" : ""}`} style={{ animationDelay: `${n * 120}ms` }}>
                <span className="truncate text-[13.5px] font-[540]">{name}</span>
                <Status tone={tone}>{level}</Status>
              </li>
            );
          })}
        </ul>
      );
    case "investigate":
      return (
        <div className={`${surface} p-5`}>
          <p className="text-[13.5px] font-[600]">{v.results[0]?.[0]}</p>
          <ul className="mt-3 space-y-2.5">
            {v.checks.map((c, n) => (
              <li key={c} className="uf-in flex items-center gap-2.5 text-[14px]" style={{ animationDelay: `${300 + n * 450}ms` }}>
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand text-white">
                  <Check className="h-3 w-3" />
                </span>
                {c}
              </li>
            ))}
          </ul>
        </div>
      );
    case "approve":
      return (
        <div className={`${surface} p-5`}>
          <p className="text-[15px] font-[600]">{v.approveTitle}</p>
          <p className="mt-1 text-[12.5px] text-muted">{v.approveTo}</p>
          <div className="mt-4 space-y-1.5" aria-hidden>
            {[92, 100, 76].map((w) => (
              <span key={w} className="block h-2 rounded-full bg-panel-2" style={{ width: `${w}%` }} />
            ))}
          </div>
          <span className="uf-in mt-5 inline-flex h-10 items-center rounded-[10px] bg-ink px-4 text-[13.5px] font-[580] text-white" style={{ animationDelay: "600ms" }}>
            {v.approveButton}
          </span>
        </div>
      );
    case "enforce":
      return (
        <div className="space-y-2.5">
          {v.enforceTo.map((to, n) => (
            <div key={to} className={`${surface} uf-in flex items-center justify-between px-4 py-3.5`} style={{ animationDelay: `${n * 350}ms` }}>
              <span className="text-[14px] font-[540]">{to}</span>
              <Status tone="neutral">{v.enforceSent}</Status>
            </div>
          ))}
        </div>
      );
    case "verify":
      return (
        <BrowserFrame url={v.results[0]?.[0] ?? ""}>
          <div className="flex flex-col items-center px-6 py-10 text-center">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand text-white">
              <Check className="h-5 w-5" />
            </span>
            <p className="mt-3 text-[15px] font-[600] text-brand">{v.verifyTitle}</p>
            <p className="mt-1 text-[13px] text-muted">{v.verifyNote}</p>
          </div>
        </BrowserFrame>
      );
    default:
      return (
        <div className={`${surface} p-5`}>
          <div className="flex items-center gap-3">
            <span aria-hidden className="relative flex h-9 w-9 items-center justify-center">
              <span className="uf-ring" />
              <span className="h-9 w-9 rounded-full bg-ink" />
            </span>
            <div>
              <p className="text-[15px] font-[600]">{v.repeatTitle}</p>
              <p className="text-[13px] text-muted">{v.repeatNote}</p>
            </div>
          </div>
          <div className="mt-4 flex items-center gap-3 text-ink/60">
            {["shopify", "aliexpress", "instagram", "meta", "google"].map((m) => (
              <Mark key={m} id={m} className="h-4 w-4" />
            ))}
          </div>
        </div>
      );
  }
}
