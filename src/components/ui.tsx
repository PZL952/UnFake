import type { ComponentProps, ReactNode } from "react";
import { isPlatformUrl } from "@/lib/platformLink";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export function Button({ variant = "primary", className, ...p }: ComponentProps<"button"> & { variant?: "primary" | "secondary" | "danger" }) {
  return (
    <button
      {...p}
      className={cx(
        "inline-flex items-center rounded-md px-3 py-1.5 text-sm font-medium shadow-xs disabled:opacity-50",
        variant === "primary" && "bg-brand text-white hover:bg-brand-dark",
        variant === "secondary" && "border border-stone-300 bg-white text-stone-800 hover:bg-stone-100",
        variant === "danger" && "bg-red-700 text-white hover:bg-red-800",
        className,
      )}
    />
  );
}

export function Card({ title, actions, children, className }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("rounded-lg border border-stone-200 bg-white p-4 shadow-xs", className)}>
      {(title || actions) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title && <h2>{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

const TONE: Record<string, string> = {
  red: "bg-red-50 text-red-800 ring-red-200",
  amber: "bg-amber-50 text-amber-800 ring-amber-200",
  green: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  blue: "bg-sky-50 text-sky-800 ring-sky-200",
  gray: "bg-stone-100 text-stone-700 ring-stone-200",
};

export function Badge({ tone = "gray", children }: { tone?: keyof typeof TONE; children: ReactNode }) {
  return <span className={cx("inline-flex rounded px-1.5 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap", TONE[tone])}>{children}</span>;
}

export const CATEGORY_LABEL: Record<string, string> = {
  suspected_fake_webshop: "Suspected fake webshop",
  suspected_impersonation: "Suspected impersonation",
  insufficient_evidence: "Insufficient evidence",
  suspected_copied_content: "Suspected copied content",
  parked_or_for_sale: "Parked / for sale",
  inactive_or_suspended: "Inactive (historical)",
  no_website: "No website",
  unrelated_business: "Unrelated",
  coupon_or_deal_site: "Coupon / deal site",
  potential_legitimate_reseller: "Possible reseller",
  authorized_or_brand_owned: "Brand-owned / authorized",
  official: "Official",
};

export function CategoryBadge({ category }: { category: string | null }) {
  const tone = category?.startsWith("suspected") ? "red" : category === "insufficient_evidence" ? "amber" : category === "official" || category === "authorized_or_brand_owned" ? "green" : "gray";
  return <Badge tone={tone}>{CATEGORY_LABEL[category ?? ""] ?? category ?? "unassessed"}</Badge>;
}

export function StatusBadge({ status }: { status: string }) {
  const tone = ["removed", "done", "customer", "confirmed_threat"].includes(status) ? (status === "confirmed_threat" ? "red" : "green") : ["failed", "not_removed"].includes(status) ? "red" : ["awaiting_approval", "running", "queued", "watch"].includes(status) ? "amber" : status === "submitted" || status === "acknowledged" || status === "approved" ? "blue" : "gray";
  return <Badge tone={tone}>{status.replaceAll("_", " ")}</Badge>;
}

/**
 * Shows a URL. Listings on big platforms (bol, Amazon, Alibaba, Instagram, …) are a normal link; any other site
 * is text that is not clickable (suspect sites stay one deliberate copy-paste away).
 */
export function Defanged({ url }: { url: string }) {
  if (isPlatformUrl(url))
    return (
      <a className="mono link break-all" href={url} target="_blank" rel="noopener noreferrer">
        {url}
      </a>
    );
  return <span className="mono">{url.replace(/^http/, "hxxp").replace(/\./g, "[.]")}</span>;
}

export function Notice({ tone = "gray", children }: { tone?: "red" | "amber" | "green" | "gray"; children: ReactNode }) {
  return <p className={cx("rounded-md px-3 py-2 text-sm ring-1 ring-inset", TONE[tone])}>{children}</p>;
}

export const fmtDate = (s: string | null | undefined) => (s ? new Date(s).toLocaleString("nl-NL", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Amsterdam" }) : "–");

/** A collapsed delete form: the operator types the exact name to confirm (no browser dialogs). */
export function DeleteForm({ action, id, name, what, warning }: { action: (form: FormData) => Promise<void>; id: string; name: string; what: string; warning: string }) {
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-red-700">Delete {what}…</summary>
      <form action={action} className="mt-2 space-y-2">
        <input type="hidden" name="id" value={id} />
        <p className="text-stone-600">{warning} This cannot be undone.</p>
        <label>
          Type <span className="font-mono">{name}</span> to confirm
          <input name="confirm" required autoComplete="off" />
        </label>
        <Button type="submit" variant="danger">Delete {what}</Button>
      </form>
    </details>
  );
}
