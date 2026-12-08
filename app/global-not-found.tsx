import "./globals.css";
import type { Metadata } from "next";
import { siteFontVars } from "@/site/fonts";

export const metadata: Metadata = { title: "404 · Unfake", robots: { index: false } };

/** 404 for URLs that match no route. Bilingual, because it is shared by the Dutch and English site. */
export default function GlobalNotFound() {
  return (
    <html lang="nl" className={siteFontVars}>
      <body className="site min-h-screen px-5 py-10 sm:px-8">
        <main className="mx-auto flex min-h-[80vh] max-w-[1200px] flex-col">
          <a href="/" className="text-2xl font-bold tracking-[-0.03em] text-charcoal">
            unfake<span className="text-brand">.</span>
          </a>
          <div className="my-auto py-20">
            <p className="fmono text-[13px] text-muted">404</p>
            <h1 className="display mt-5 text-[2.5rem] sm:text-[4rem]">Deze pagina bestaat niet (meer).</h1>
            <p lang="en" className="mt-4 text-lg text-muted">
              This page doesn&apos;t exist (anymore).
            </p>
            <p className="mt-10 flex flex-wrap gap-3">
              <a href="/" className="rounded-[5px] bg-brand px-5 py-3 font-medium text-white hover:bg-brand-dark">
                Naar de homepage
              </a>
              <a href="/en" lang="en" className="rounded-[5px] border border-charcoal/25 px-5 py-3 font-medium hover:border-charcoal">
                English site
              </a>
            </p>
          </div>
        </main>
      </body>
    </html>
  );
}
