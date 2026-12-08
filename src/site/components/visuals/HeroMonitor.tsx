"use client";

import { HOME } from "../../content/home";
import type { Locale } from "../../i18n";
import { useInView, useStepper } from "./hooks";
import { Mark, Status, surface, type Tone } from "./parts";

const CHANNEL_MARKS = [
  ["shopify", "wordpress", "squarespace"],
  ["etsy", "vinted", "alibabadotcom"],
  ["instagram", "facebook", "tiktok"],
  ["meta", "googleads"],
];
const TONES: Tone[] = ["alert", "progress", "progress", "neutral", "done"];
/** Ticks per loop: each finding enters one tick after the previous and moves one status per tick. */
const TICKS = 10;

/**
 * Hero: channels feed into the Unfake engine, findings come out and move through the case statuses.
 * Calm by design: one flowing dot per channel, one pulse, one status change per tick.
 */
export function HeroMonitor({ locale }: { locale: Locale }) {
  const t = HOME[locale].monitor;
  const [ref, inView, seen] = useInView<HTMLDivElement>();
  const { i: tick } = useStepper(TICKS, 1500, inView, 3);
  const last = t.statuses.length - 1;

  return (
    <div ref={ref} className={`relative ${seen ? "uf-on" : ""}`} role="img" aria-label={t.label}>
      <div className="grid items-center gap-6 lg:grid-cols-[1fr_auto_1.15fr] lg:gap-0">
        {/* Channels */}
        <div>
          <p className="mb-3 text-[12.5px] font-[540] text-muted">{t.channelsTitle}</p>
          <ul className="grid grid-cols-2 gap-2 lg:grid-cols-1 lg:gap-3">
            {t.channels.map((name, i) => (
              <li key={name} className="flex items-center">
                <div className={`${surface} flex min-w-0 flex-1 items-center justify-between gap-3 px-3.5 py-3 lg:flex-none lg:basis-[78%]`}>
                  <span className="text-[13.5px] leading-snug font-[540]">{name}</span>
                  <span className="hidden shrink-0 items-center gap-1.5 text-ink/70 sm:flex">
                    {CHANNEL_MARKS[i]?.map((m) => (
                      <Mark key={m} id={m} className="h-3.5 w-3.5" />
                    ))}
                  </span>
                </div>
                <span aria-hidden className="relative hidden h-px flex-1 bg-ink/15 lg:block">
                  <span className="uf-dot" style={{ animationDelay: `${i * 0.6}s` }} />
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* Engine */}
        <div className="flex items-center justify-center lg:px-2">
          <div className={`${surface} relative flex w-full flex-col items-center px-6 py-6 text-center lg:w-[190px] lg:py-8`}>
            <span aria-hidden className="relative mb-4 flex h-11 w-11 items-center justify-center">
              <span className="uf-ring" />
              <span className="uf-ring" style={{ animationDelay: "1.2s" }} />
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-ink text-[15px] font-[650] text-white">u.</span>
            </span>
            <p className="text-[17px] font-[620] tracking-[-0.02em]">
              {t.engine}
              <span className="text-brand">.</span>
            </p>
            <Status tone="done" className="mt-1 text-brand">
              {t.engineStatus}
            </Status>
            <p className="mt-2 text-[12px] leading-snug text-muted">{t.engineSub}</p>
          </div>
        </div>

        {/* Findings feed */}
        <div className="flex items-center">
          <span aria-hidden className="relative hidden h-px w-10 bg-ink/15 lg:block">
            <span className="uf-dot" style={{ animationDelay: "0.3s" }} />
          </span>
          <div className={`${surface} min-w-0 flex-1 p-2`}>
            <p className="px-2.5 pt-1.5 pb-2 text-[12.5px] font-[540] text-muted">{t.feedTitle}</p>
            <ul>
              {t.findings.map(([name, kind], k) => {
                const visible = tick >= k;
                const s = Math.max(0, Math.min(last, tick - k));
                return (
                  <li
                    key={name}
                    className={`flex items-center justify-between gap-3 rounded-[10px] px-2.5 py-2.5 transition-all duration-500 ${visible ? "opacity-100" : "opacity-0"} ${visible && s === 0 ? "bg-alert-soft/70" : ""}`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-[13.5px] font-[540]">{name}</span>
                      <span className="block text-[12px] text-muted">{kind}</span>
                    </span>
                    <Status tone={TONES[s] ?? "neutral"} className={s === last ? "text-brand" : ""}>
                      {t.statuses[s]}
                    </Status>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
