import Link from "next/link";
import { Notice } from "@/components/ui";
import { requestScan } from "./actions";

export const metadata = {
  title: "Gratis merkscan",
  description: "Vraag een gratis, vrijblijvende merkscan aan: wij zoeken naar nep-webshops, lookalike-domeinen en misbruik van je merk, in Nederland, België en wereldwijd.",
  alternates: { canonical: "/gratis-scan" },
};

const PLAN_NAMES: Record<string, string> = { protect: "Protect", growth: "Growth", enterprise: "Enterprise" };

export default async function FreeScan({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; plan?: string; website?: string }> }) {
  const { ok, error, plan, website } = await searchParams;
  const planName = plan ? PLAN_NAMES[plan] : undefined;
  if (ok)
    return (
      <main className="glow">
        <div className="mx-auto max-w-xl px-4 py-24">
        <p className="grid h-12 w-12 place-items-center rounded-full bg-mint/15 text-xl text-mint">✓</p>
        <h1 className="mt-6 text-4xl font-bold">Bedankt, je aanvraag is binnen</h1>
        <p className="mt-4 text-white/65">
          We bekijken je aanvraag zelf en nemen contact met je op zodra we de scan hebben gedaan. Dat is meestal binnen een paar werkdagen.
        </p>
        <Link href="/" className="link mt-8 inline-block">Terug naar de homepage</Link>
        </div>
      </main>
    );
  return (
    <main className="glow">
      <div className="mx-auto grid max-w-6xl gap-12 px-4 py-16 lg:grid-cols-[1fr_1.1fr] lg:py-24">
      <div>
      <p className="text-sm font-semibold tracking-[0.14em] text-mint uppercase">Gratis merkscan</p>
      <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">Wat staat er online over jouw merk?</h1>
      <p className="mt-5 text-lg text-white/65">
        We kijken eenmalig naar lookalike-domeinen, nep-webshops en verdachte zoekresultaten rond je merk: in Nederland en België, en wereldwijd op marketplaces en social media. Je krijgt een
        overzicht van wat we vonden, ook als er niets verdachts tussen zit. Geen verplichtingen.
      </p>
      <ul className="mt-8 space-y-3 text-white/75">
        {["Lookalike-domeinen en nieuwe registraties", "Nep-webshops met je merk of producten", "Verdachte zoekresultaten in NL en BE", "Marketplaces en social media wereldwijd", "Persoonlijk bekeken, niet automatisch verstuurd", "Gratis en vrijblijvend, geen betaalgegevens nodig"].map((t) => (
          <li key={t} className="flex gap-3">
            <span aria-hidden className="text-mint">✓</span>
            {t}
          </li>
        ))}
      </ul>
      </div>
      <form action={requestScan} className="space-y-4 self-start rounded-3xl bg-white p-6 text-stone-900 shadow-2xl shadow-black/40 sm:p-8">
        {error && <Notice tone="red">{error}</Notice>}
        <label>
          Bedrijf of merk
          <input name="company" required maxLength={200} autoComplete="organization" />
        </label>
        <label>
          Website
          <input name="website" required maxLength={300} placeholder="jouwmerk.nl" autoComplete="url" defaultValue={website?.slice(0, 300)} />
        </label>
        <label>
          Je naam <span className="font-normal text-stone-500">(optioneel)</span>
          <input name="contact_name" maxLength={200} autoComplete="name" />
        </label>
        <label>
          Zakelijk e-mailadres
          <input name="email" type="email" required maxLength={320} autoComplete="email" />
        </label>
        <label>
          Waar maak je je zorgen over? <span className="font-normal text-stone-500">(optioneel)</span>
          <textarea name="message" rows={4} maxLength={2000} defaultValue={planName ? `Interesse in ${planName}.` : ""} />
        </label>
        {/* Honeypot: hidden from people, filled in by bots. */}
        <div aria-hidden className="absolute -left-[9999px]">
          <label>
            Laat dit veld leeg
            <input name="hp" tabIndex={-1} autoComplete="off" />
          </label>
        </div>
        <label className="flex items-start gap-2 font-normal">
          <input type="checkbox" name="consent" required className="mt-1" />
          <span>
            Unfake mag deze gegevens gebruiken om de scan te doen en contact met mij op te nemen. Zie de{" "}
            <Link href="/privacy" className="text-brand underline underline-offset-2">privacyverklaring</Link>.
          </span>
        </label>
        <button type="submit" className="w-full rounded-full bg-ink px-5 py-3 font-semibold text-white hover:bg-brand">Verstuur aanvraag</button>
      </form>
      </div>
    </main>
  );
}
