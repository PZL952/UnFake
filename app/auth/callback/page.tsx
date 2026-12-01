"use client";
import { createBrowserClient } from "@supabase/ssr";
import { useEffect, useState } from "react";
import { safeNext } from "@/lib/safeNext";

/**
 * Landing page for links in auth emails (invite, password reset). Supports the three shapes Supabase
 * can send: ?code= (PKCE), ?token_hash=&type= (custom email template) and #access_token= (implicit).
 */
export default function AuthCallback() {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    // detectSessionInUrl off: the tokens are handled below exactly once (auto-detection would use the code first).
    const db = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL as string, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY as string, {
      auth: { detectSessionInUrl: false },
    });
    const url = new URL(window.location.href);
    const hash = new URLSearchParams(url.hash.slice(1));
    const next = safeNext(url.searchParams.get("next"));
    (async () => {
      let error: unknown = hash.get("error") ?? url.searchParams.get("error");
      const code = url.searchParams.get("code");
      const tokenHash = url.searchParams.get("token_hash");
      const type = url.searchParams.get("type") as "invite" | "recovery" | "email" | "magiclink" | null;
      if (!error && code) ({ error } = await db.auth.exchangeCodeForSession(code));
      else if (!error && tokenHash && type) ({ error } = await db.auth.verifyOtp({ token_hash: tokenHash, type }));
      else if (!error && hash.get("access_token") && hash.get("refresh_token"))
        ({ error } = await db.auth.setSession({ access_token: hash.get("access_token") as string, refresh_token: hash.get("refresh_token") as string }));
      else if (!error) error = "missing token";
      if (error) {
        console.error("auth callback failed:", error);
        setFailed(true);
        window.location.replace("/login?error=link");
        return;
      }
      window.location.replace(next);
    })();
  }, []);
  return (
    <main className="mx-auto max-w-sm px-4 py-24 text-sm text-stone-600">
      {failed ? "De link is verlopen of al gebruikt." : "Even geduld, je wordt ingelogd…"}
    </main>
  );
}
