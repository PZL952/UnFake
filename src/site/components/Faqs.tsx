import type { Faq } from "../content/faq";

/** Accessible FAQ list (native details/summary: keyboard and screen-reader friendly, no JavaScript). */
export function Faqs({ items }: { items: Faq[] }) {
  return (
    <div className="divide-y divide-line border-y border-line">
      {items.map(([q, a]) => (
        <details key={q} className="group py-5">
          <summary className="flex cursor-pointer list-none items-start justify-between gap-6 text-lg font-medium focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand [&::-webkit-details-marker]:hidden">
            {q}
            <span aria-hidden className="fmono mt-0.5 text-xl leading-none text-muted transition-transform group-open:rotate-45">
              +
            </span>
          </summary>
          <p className="mt-3 max-w-3xl leading-relaxed text-muted">{a}</p>
        </details>
      ))}
    </div>
  );
}
