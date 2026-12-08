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
          <a href="/" className="text-2xl font-bold tracking-[-0.03em] text-ink">
            unfake<span className="text-brand">.</span>
          </a>
          <div className="my-auto py-20">
            <p className="text-[13.5px] text-muted">404</p>
            <h1 className="t-h1 mt-5 max-w-[16ch]">Deze pagina bestaat niet (meer).</h1>
            <p lang="en" className="mt-4 text-lg text-muted">
              This page doesn&apos;t exist (anymore).
            </p>
            <p className="mt-10 flex flex-wrap gap-3">
              <a href="/" className="inline-flex h-12 items-center rounded-[12px] bg-ink px-6 font-[580] text-white">
                Naar de homepage
              </a>
              <a href="/en" lang="en" className="inline-flex h-12 items-center rounded-[12px] px-6 font-[580] ring-1 ring-line hover:ring-ink/40">
                English site
              </a>
            </p>
          </div>
        </main>
      </body>
    </html>
  );
}
