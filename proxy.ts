import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import { LANG_COOKIE } from "./src/site/i18n";

/**
 * Refreshes the Supabase session cookie. Authorization itself happens server-side in each layout/action + RLS.
 * On the Dutch home page only: a visitor who chose English with the language switcher (cookie) goes to /en.
 * There is no detection by IP or browser language.
 */
export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/") {
    if (request.cookies.get(LANG_COOKIE)?.value === "en") return NextResponse.redirect(new URL("/en", request.url), 307);
    return NextResponse.next();
  }
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return response;
  const db = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const c of list) request.cookies.set(c.name, c.value);
        response = NextResponse.next({ request });
        for (const c of list) response.cookies.set(c.name, c.value, c.options);
      },
    },
  });
  await db.auth.getUser();
  return response;
}

export const config = { matcher: ["/", "/ops/:path*", "/portal/:path*", "/login/:path*", "/account/:path*"] };
