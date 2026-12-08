import type { Faq } from "../content/faq";

/** Accessible FAQ list (native details/summary: keyboard and screen-reader friendly, no JavaScript). */
export function Faqs({ items }: { items: Faq[] }) {
  return (
    <div className="divide-y divide-white/10 border-y border-white/10">
      {items.map(([q, a]) => (
        <details key={q} className="group py-5">
          <summary className="flex cursor-pointer list-none items-start justify-between gap-6 text-lg font-medium focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-mint [&::-webkit-details-marker]:hidden">
            {q}
            <span aria-hidden className="mt-0.5 text-2xl leading-none text-mint transition group-open:rotate-45">
              +
            </span>
          </summary>
          <p className="mt-3 max-w-3xl leading-relaxed text-white/65">{a}</p>
        </details>
      ))}
    </div>
  );
}
