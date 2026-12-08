import type { Faq } from "../content/faq";

/** Accessible FAQ list (native details/summary: keyboard and screen-reader friendly, no JavaScript). */
export function Faqs({ items }: { items: Faq[] }) {
  return (
    <div className="divide-y divide-line border-y border-line">
      {items.map(([q, a]) => (
        <details key={q} className="group py-6">
          <summary className="flex cursor-pointer list-none items-start justify-between gap-6 text-[19px] font-[520] tracking-[-0.015em] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand [&::-webkit-details-marker]:hidden">
            {q}
            <span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-panel text-ink transition-colors group-open:bg-ink group-open:text-white">
              <svg aria-hidden viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                <path d="M3 8h10" />
                <path d="M8 3v10" className="group-open:hidden" />
              </svg>
            </span>
          </summary>
          <p className="mt-3 max-w-[40rem] leading-relaxed text-muted">{a}</p>
        </details>
      ))}
    </div>
  );
}
