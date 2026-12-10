import type { ComponentProps, ReactNode } from "react";
import { isPlatformUrl } from "@/lib/platformLink";

import { btnClass, cx } from "./app/ui";

// Legacy primitives used by older ops pages, restyled onto the app design system (docs/APP_DESIGN.md).
export function Button({ variant = "primary", className, ...p }: ComponentProps<"button"> & { variant?: "primary" | "secondary" | "danger" }) {
  return <button {...p} className={cx(btnClass(variant === "primary" ? "primary" : variant === "danger" ? "danger" : "secondary"), className)} />;
}

export function Card({ title, actions, children, className }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("rounded-xl border border-line bg-white p-4", className)}>
      {(title || actions) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          {title && <h2>{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

const TONE: Record<string, string> = {
  red: "bg-alert",
  amber: "bg-warn-dot",
  green: "bg-brand",
  blue: "bg-ink",
  gray: "bg-subtle",
};

/** Status as a dot plus text (no colored pills). */
export function Badge({ tone = "gray", children }: { tone?: keyof typeof TONE; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md bg-panel px-1.5 py-0.5 text-[11.5px] font-[540] whitespace-nowrap text-ink/80">
      <span className={cx("size-1.5 rounded-full", TONE[tone])} aria-hidden="true" />
      {children}
    </span>
  );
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
  compatible_accessory: "Compatible accessory",
  secondhand_resale: "Second-hand resale",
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

const NOTICE: Record<string, string> = { red: "border-[#efcfc6] bg-alert-soft", amber: "border-[#ecd9a6] bg-[#fdf9ee]", green: "border-[#cfe5d8] bg-tint", gray: "border-line bg-canvas" };
export function Notice({ tone = "gray", children }: { tone?: "red" | "amber" | "green" | "gray"; children: ReactNode }) {
  return <p role={tone === "red" ? "alert" : undefined} className={cx("rounded-xl border px-4 py-2.5 text-[13px]", NOTICE[tone])}>{children}</p>;
}

export const fmtDate = (s: string | null | undefined) => (s ? new Date(s).toLocaleString("nl-NL", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Amsterdam" }) : "–");

/** A collapsed delete form: the operator types the exact name to confirm (no browser dialogs). */
export function DeleteForm({ action, id, name, what, warning }: { action: (form: FormData) => Promise<void>; id: string; name: string; what: string; warning: string }) {
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-alert-ink">Delete {what}…</summary>
      <form action={action} className="mt-2 space-y-2">
        <input type="hidden" name="id" value={id} />
        <p className="text-muted">{warning} This cannot be undone.</p>
        <label>
          Type <span className="font-mono">{name}</span> to confirm
          <input name="confirm" required autoComplete="off" />
        </label>
        <Button type="submit" variant="danger">Delete {what}</Button>
      </form>
    </details>
  );
}
