import { HOME } from "../../content/home";
import type { Locale } from "../../i18n";
import { Check } from "../icons";
import { surface } from "./parts";

/** Your brand → Unfake → what you see. The middle column is the managed service, so it carries the weight. */
export function PartnerFlow({ locale }: { locale: Locale }) {
  const t = HOME[locale].partner;
  return (
    <div className="uf-on grid items-center gap-3 rounded-[20px] bg-panel p-4 sm:p-8 lg:grid-cols-[1fr_auto_1.2fr_auto_1fr] lg:gap-0 lg:rounded-[24px] lg:p-10">
      {t.columns.map((col, k) => (
        <Column key={col.title} col={col} k={k} last={k === t.columns.length - 1} />
      ))}
    </div>
  );
}

function Column({ col, k, last }: { col: { title: string; items: string[] }; k: number; last: boolean }) {
  const mid = k === 1;
  return (
    <>
      <div className={mid ? "rounded-[16px] bg-ink p-6 text-white lg:p-7" : `${surface} p-5 lg:p-6`}>
        <p className={`text-[17px] font-[600] tracking-[-0.015em] ${mid ? "" : ""}`}>
          {col.title}
          {mid && <span className="text-[#5fd39a]">.</span>}
        </p>
        <ul className="mt-4 space-y-2.5">
          {col.items.map((item) => (
            <li key={item} className={`flex gap-2.5 text-[14.5px] leading-snug ${mid ? "text-white/85" : "text-muted"}`}>
              <Check className={`mt-[0.15em] h-4 w-4 shrink-0 ${mid ? "text-[#5fd39a]" : "text-brand"}`} />
              {item}
            </li>
          ))}
        </ul>
      </div>
      {!last && (
        <span aria-hidden className="relative mx-auto block h-8 w-px bg-ink/20 lg:h-px lg:w-12">
          <span className="uf-dot left-1/2 hidden lg:block" style={{ animationDelay: `${k * 1.4}s` }} />
        </span>
      )}
    </>
  );
}
