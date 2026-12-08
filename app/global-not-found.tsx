import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "404 · Unfake", robots: { index: false } };

/** 404 for URLs that match no route. Bilingual, because it is shared by the Dutch and English site. */
export default function GlobalNotFound() {
  return (
    <html lang="nl">
      <body className="site grid min-h-screen place-items-center bg-ink px-5 text-white">
        <main className="max-w-lg text-center">
          <p className="text-2xl font-bold tracking-tight">
            unfake<span className="text-mint">.</span>
          </p>
          <h1 className="mt-10 text-5xl font-bold tracking-tight">404</h1>
          <p className="mt-4 text-white/70">Deze pagina bestaat niet (meer).</p>
          <p lang="en" className="mt-1 text-white/50">
            This page doesn&apos;t exist (anymore).
          </p>
          <p className="mt-8 flex justify-center gap-3">
            <a href="/" className="rounded-full bg-mint px-5 py-2.5 font-semibold text-ink hover:bg-white">
              Naar de homepage
            </a>
            <a href="/en" lang="en" className="rounded-full border border-white/25 px-5 py-2.5 font-medium hover:border-white/60">
              English site
            </a>
          </p>
        </main>
      </body>
    </html>
  );
}
