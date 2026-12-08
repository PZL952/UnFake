import type { ReactNode } from "react";
import { MARKS } from "./marks";

/** White UI surface inside a grey panel: the one "card" shape the visuals use (DESIGN.md, Illustration style). */
export const surface = "rounded-[14px] bg-white shadow-[0_0_0_1px_rgba(14,15,15,0.07),0_12px_32px_-24px_rgba(14,15,15,0.35)]";

/** Marks that are wordmarks in a square box (unreadable when small): we set the name instead. */
const WORDMARKS = new Set(["aliexpress", "ebay", "wix", "woocommerce", "adyen"]);

/** Brand mark from Simple Icons, or a set wordmark where no usable mark is available. */
export function Mark({ id, className = "h-5 w-5" }: { id: string; className?: string }) {
  const m = MARKS[id];
  if (!m || WORDMARKS.has(id)) return <span className="text-[15px] font-[650] tracking-[-0.02em]">{m?.name ?? id}</span>;
  return (
    <svg role="img" aria-label={m.name} viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d={m.path} />
    </svg>
  );
}

export type Tone = "neutral" | "alert" | "progress" | "done";
const toneDot: Record<Tone, string> = { neutral: "bg-ink/30", alert: "bg-alert", progress: "bg-[#c9a227]", done: "bg-brand" };

/** Status as a dot plus text (no pills or badges). */
export function Status({ tone, children, className = "" }: { tone: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-[12.5px] font-[540] ${className}`}>
      <span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${toneDot[tone]}`} />
      {children}
    </span>
  );
}

/** Minimal browser window with an address bar. */
export function BrowserFrame({ url, warn, children, className = "" }: { url: string; warn?: boolean; children: ReactNode; className?: string }) {
  return (
    <div className={`${surface} overflow-hidden ${className}`}>
      <div className="flex items-center gap-2 border-b border-line px-3 py-2">
        <span aria-hidden className="flex gap-1">
          {[0, 1, 2].map((i) => (
            <span key={i} className="h-2 w-2 rounded-full bg-ink/10" />
          ))}
        </span>
        <span className={`ml-1 min-w-0 flex-1 truncate rounded-md px-2 py-1 font-[480] text-[12px] ${warn ? "bg-alert-soft text-alert" : "bg-panel text-muted"}`}>{url}</span>
      </div>
      {children}
    </div>
  );
}

/** The illustrated example product (a tote bag) used across visuals. Plain shapes, no photography. */
export function ProductArt({ className = "", tint = "#e9e4da" }: { className?: string; tint?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 120 120" className={className}>
      <rect width="120" height="120" fill="#f4f2ee" />
      <path d="M44 42c0-12 7-19 16-19s16 7 16 19" fill="none" stroke="#2b2b28" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M30 42h60l-6 56H36z" fill={tint} />
      <path d="M30 42h60l-1 9H31z" fill="#000" opacity=".06" />
      <rect x="50" y="62" width="20" height="9" rx="1.5" fill="#0f7a4d" />
    </svg>
  );
}

/** Small "Example" label in the corner of an illustrated visual, so nothing reads as a real case. */
export function ExampleTag({ children }: { children: ReactNode }) {
  return <span className="text-[12px] font-[520] tracking-[0.01em] text-muted">{children}</span>;
}

/** Mark plus name (logo rows): recognisable even for lesser-known hosts and registrars. */
export function Logo({ id }: { id: string }) {
  const m = MARKS[id];
  if (!m || WORDMARKS.has(id)) return <span className="text-[16px] font-[620] tracking-[-0.02em]">{m?.name ?? id}</span>;
  return (
    <span className="inline-flex items-center gap-2">
      <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
        <path d={m.path} />
      </svg>
      <span className="text-[15px] font-[560] tracking-[-0.01em]">{m.name}</span>
    </span>
  );
}
