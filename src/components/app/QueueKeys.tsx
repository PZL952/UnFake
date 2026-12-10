"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Keyboard navigation for the review queue: j / ↓ next, k / ↑ previous, Enter opens the full page, Escape
 * closes the pane, / focuses search, w / d press the pane's Watch / Dismiss buttons (Dismiss still needs a reason
 * where the rules require one; the server refuses it otherwise). Ignored while typing in a field.
 */
export function QueueKeys({ ids, selected, hrefFor, closeHref }: { ids: string[]; selected?: string; hrefFor: Record<string, string>; closeHref: string }) {
  const router = useRouter();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName))) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const i = selected ? ids.indexOf(selected) : -1;
      const go = (j: number) => {
        const id = ids[Math.max(0, Math.min(ids.length - 1, j))];
        if (id && hrefFor[id]) {
          e.preventDefault();
          router.push(hrefFor[id], { scroll: false });
          document.querySelector(`[data-row="${id}"]`)?.scrollIntoView({ block: "nearest" });
        }
      };
      if (e.key === "j" || e.key === "ArrowDown") go(i + 1);
      else if (e.key === "k" || e.key === "ArrowUp") go(i < 0 ? 0 : i - 1);
      else if (e.key === "Enter" && selected) {
        e.preventDefault();
        router.push(`/ops/findings/${selected}`);
      } else if (e.key === "Escape" && selected) router.push(closeHref, { scroll: false });
      else if (e.key === "/") {
        e.preventDefault();
        (document.getElementById("queue-search") as HTMLInputElement | null)?.focus();
      } else if (e.key === "w" || e.key === "d") {
        const btn = document.getElementById(e.key === "w" ? "qa-watch" : "qa-dismiss") as HTMLButtonElement | null;
        if (btn) {
          e.preventDefault();
          btn.click();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ids, selected, hrefFor, closeHref, router]);
  return null;
}
