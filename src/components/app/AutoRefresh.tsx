"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Re-fetches the server data of the current page every `seconds` while it is open and visible. Unlike
 * <meta http-equiv="refresh"> it stops when you navigate away, so it never pulls you back to this page.
 */
export function AutoRefresh({ seconds = 15 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, seconds * 1000);
    return () => clearInterval(t);
  }, [router, seconds]);
  return null;
}
