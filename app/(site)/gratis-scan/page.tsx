import Link from "next/link";
import { Notice } from "@/components/ui";
import { requestScan } from "./actions";

export const metadata = { title: "Gratis merkscan" };

export default async function FreeScan({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; plan?: string }> }) {
  const { ok, error, plan } = await searchParams;
  if (ok)
    return (
      <main className="mx-auto max-w-xl px-4 py-20">
        <h1 className="text-3xl">Bedankt, je aanvraag is binnen</h1>
        <p className="mt-4 text-stone-600">
          We bekijken je aanvraag zelf en nemen contact met je op zodra we de scan hebben gedaan. Dat is meestal binnen een paar werkdagen.
        </p>
        <Link href="/" className="link mt-8 inline-block">Terug naar de homepage</Link>
      </main>
    );
  return (
    <main className="mx-auto max-w-xl px-4 py-16">
      <h1 className="text-3xl">Vraag een gratis merkscan aan</h1>
      <p className="mt-4 text-stone-600">
        We kijken eenmalig naar lookalike-domeinen, nep-webshops en verdachte zoekresultaten rond je merk in Nederland en België. Je krijgt een
        overzicht van wat we vonden, ook als er niets verdachts tussen zit. Geen verplichtingen.
      </p>
      <form action={requestScan} className="mt-8 space-y-4">
        {error && <Notice tone="red">{error}</Notice>}
        <label>
          Bedrijf of merk
          <input name="company" required maxLength={200} autoComplete="organization" />
        </label>
        <label>
          Website
          <input name="website" required maxLength={300} placeholder="jouwmerk.nl" autoComplete="url" />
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
          <textarea name="message" rows={4} maxLength={2000} defaultValue={plan ? `Interesse in ${plan === "growth" ? "Growth" : "Protect"}.` : ""} />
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
            <Link href="/privacy" className="link">privacyverklaring</Link>.
          </span>
        </label>
        <button type="submit" className="rounded-md bg-brand px-5 py-2.5 font-medium text-white hover:bg-brand-dark">Verstuur aanvraag</button>
      </form>
    </main>
  );
}
