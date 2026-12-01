import Link from "next/link";
import type { ReactNode } from "react";
import { PLANS } from "@/lib/site";
import { HeroMonitor } from "./HeroMonitor";

export const metadata = { title: { absolute: "Unfake – Protect what's real" } };

const icon = (d: ReactNode) => (
  <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    {d}
  </svg>
);

const SOURCES = [
  [icon(<><path d="M3 9h18l-1.5 10.5a1 1 0 0 1-1 .5H5.5a1 1 0 0 1-1-.5z" /><path d="M8 9V7a4 4 0 0 1 8 0v2" /></>), "Nep-webshops", "Shops die jouw producten met grote kortingen 'verkopen', vaak met een domeinnaam waarin je merk niet eens voorkomt."],
  [icon(<><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z" /></>), "Lookalike-domeinen", "Tikfouten, andere extensies en combinaties als jouwmerk-outlet.shop, ook direct na registratie."],
  [icon(<><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>), "Zoekmachines", "Google-resultaten op je merknaam met woorden als sale, outlet en korting, in Nederland en België."],
  [icon(<><path d="M4 7h16v13H4z" /><path d="M4 7l2-4h12l2 4M9 11h6" /></>), "Marketplaces", "Listings op onder meer bol en Amazon met je merknaam, zonder ze te scrapen achter een login."],
] as const;

const STEPS = [
  ["Ontdekken", "We zoeken continu naar lookalike-domeinen, nieuw geregistreerde domeinen, zoekresultaten met je merknaam en marketplace-listings."],
  ["Beoordelen", "Eerst met vaste regels (domeinleeftijd, webshop-kenmerken, gedeelde shop-kits), daarna door een mens. Echte resellers vallen af."],
  ["Jij beslist", "Je ziet per zaak het bewijs in je portaal. Pas als jij akkoord geeft, ondernemen we actie."],
  ["Wij handelen af", "We dienen klachten in bij hosting, registrar of platform, volgen ze op en controleren of de site echt offline is."],
] as const;

const PROMISES = [
  ["Feiten, geen beschuldigingen", "Een vondst is nog geen inbreuk. We melden wat we zagen en onderscheiden echte resellers van nep."],
  ["Niets gaat automatisch de deur uit", "Elke klacht wordt door ons opgesteld en pas ingediend na jouw akkoord."],
  ["Verwijderd is écht verwijderd", "Een zaak staat pas op 'verwijderd' als we zelf hebben gecontroleerd dat de inhoud weg is."],
  ["Mensen beslissen", "Software zoekt en sorteert. De beoordeling en de klacht liggen bij mensen."],
] as const;

const PORTAL = [
  "Elke zaak met adres, bewijs (met SHA-256-vingerafdruk) en de klacht die we willen sturen",
  "Akkoord geven met één vinkje, alleen door wie daarvoor de rol heeft",
  "Verloop per zaak en een maandrapport dat je kunt afdrukken",
] as const;

const FAQ = [
  ["Wat krijg ik bij een gratis merkscan?", "We scannen je merk eenmalig op lookalike-domeinen, nep-webshops en verdachte zoekresultaten en sturen je een overzicht van wat we vonden, inclusief wat er níet verdacht is."],
  ["Hoe snel hoor ik iets?", "We bekijken elke aanvraag zelf, dus niet automatisch. Meestal hoor je binnen een paar werkdagen van ons."],
  ["Wat hebben jullie van mij nodig om takedowns te doen?", "Een schriftelijke machtiging om namens je merk op te treden, plus je merkregistratie. Die leggen we vast voordat we iets indienen."],
  ["Wat als een gevonden shop een echte reseller is?", "Dan blijft hij buiten de zaken. Je kunt je geautoriseerde verkopers aan ons doorgeven, zodat ze niet opnieuw opduiken."],
] as const;

const primary = "inline-flex items-center gap-2 rounded-full bg-mint px-6 py-3 font-semibold text-ink transition hover:bg-white";
const secondary = "inline-flex items-center gap-2 rounded-full border border-white/20 px-6 py-3 font-medium text-white transition hover:border-white/50";

export default function Home() {
  return (
    <main>
      <section className="glow relative overflow-hidden">
        <div aria-hidden className="grid-bg absolute inset-0" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-4 pt-16 pb-20 lg:grid-cols-[1.1fr_1fr] lg:pt-24 lg:pb-28">
          <div className="rise">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium tracking-[0.14em] text-white/70 uppercase">
              <span className="h-1.5 w-1.5 rounded-full bg-mint" /> Merkbescherming, beheerd door experts
            </p>
            <h1 className="mt-6 text-5xl leading-[1.02] font-bold tracking-tight sm:text-6xl lg:text-7xl">
              Protect what&apos;s real<span className="text-mint">.</span>
            </h1>
            <p className="mt-6 text-xl font-medium text-white/90 sm:text-2xl">Nep-webshops verkopen jouw merk. Wij halen ze offline.</p>
            <p className="mt-4 max-w-xl text-white/60">
              Wij vinden nep-webshops, lookalike-domeinen en misbruik van je merknaam in Nederland en België, en handelen de takedowns af. Jij
              houdt de regie.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link href="/gratis-scan" className={primary}>
                Vraag een gratis merkscan aan <span aria-hidden>→</span>
              </Link>
              <Link href="#hoe-het-werkt" className={secondary}>Hoe het werkt</Link>
            </div>
          </div>
          <div className="rise [animation-delay:150ms]">
            <HeroMonitor />
          </div>
        </div>
      </section>

      <section className="border-y border-white/10 bg-white/[0.02]">
        <div className="mx-auto max-w-6xl px-4 py-20">
          <p className="text-sm font-semibold tracking-[0.14em] text-mint uppercase">Detect · Stop · Protect</p>
          <h2 className="mt-3 max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">Wat we voor je in de gaten houden</h2>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {SOURCES.map(([ic, title, text]) => (
              <div key={title} className="reveal rounded-2xl border border-white/10 bg-panel p-6 transition hover:border-mint/40">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-mint/10 text-mint">{ic}</span>
                <h3 className="mt-5 font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-white/60">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="hoe-het-werkt" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-24">
        <p className="text-sm font-semibold tracking-[0.14em] text-mint uppercase">Hoe het werkt</p>
        <h2 className="mt-3 max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">Van vondst tot offline, in vier stappen</h2>
        <figure className="reveal mt-10">
          <div className="relative">
            <div aria-hidden className="absolute -inset-4 rounded-[2rem] bg-mint/10 blur-3xl" />
            <video
              className="relative block aspect-video w-full rounded-2xl border border-white/10 bg-panel shadow-2xl shadow-black/50"
              autoPlay
              muted
              loop
              playsInline
              preload="metadata"
              poster="/media/werkwijze.jpg"
              aria-label="Animatie: wij zoeken, wij beoordelen, jij geeft akkoord, wij halen het offline"
            >
              <source src="/media/werkwijze.mp4" type="video/mp4" />
            </video>
          </div>
          <figcaption className="mt-3 text-center text-xs text-white/40">Animatie met verzonnen voorbeelden</figcaption>
        </figure>
        <ol className="relative mt-12 grid gap-8 md:grid-cols-4">
          <span aria-hidden className="absolute top-5 right-[12%] left-[12%] hidden h-px bg-gradient-to-r from-mint/0 via-mint/40 to-mint/0 md:block" />
          {STEPS.map(([title, text], i) => (
            <li key={title} className="reveal relative">
              <span className="relative grid h-10 w-10 place-items-center rounded-full border border-mint/40 bg-ink text-sm font-semibold text-mint">{i + 1}</span>
              <h3 className="mt-5 text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-white/60">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="portaal" className="scroll-mt-20 border-y border-white/10 bg-white/[0.02]">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-24 lg:grid-cols-[1fr_1.35fr]">
          <div>
            <p className="text-sm font-semibold tracking-[0.14em] text-mint uppercase">Klantportaal</p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Alles inzichtelijk. Niets zonder jouw akkoord.</h2>
            <ul className="mt-8 space-y-4">
              {PORTAL.map((p) => (
                <li key={p} className="flex gap-3 text-white/75">
                  <span aria-hidden className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-mint/15 text-xs text-mint">✓</span>
                  {p}
                </li>
              ))}
            </ul>
          </div>
          <figure className="reveal">
            <div className="overflow-hidden rounded-2xl border border-white/10 bg-panel shadow-2xl shadow-black/50">
              <div className="flex items-center gap-2 border-b border-white/10 px-4 py-2.5">
                <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                <span className="ml-3 truncate rounded-md bg-white/5 px-3 py-0.5 text-xs text-white/45">unfake / portaal</span>
              </div>
              <video className="block aspect-[16/10] w-full bg-white" autoPlay muted loop playsInline preload="metadata" poster="/media/portal-tour.jpg">
                <source src="/media/portal-tour.mp4" type="video/mp4" />
                <source src="/media/portal-tour.webm" type="video/webm" />
              </video>
            </div>
            <figcaption className="mt-3 text-center text-xs text-white/40">Opname van het echte klantportaal, met fictieve testgegevens</figcaption>
          </figure>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-24">
        <p className="text-sm font-semibold tracking-[0.14em] text-mint uppercase">Onze werkwijze</p>
        <h2 className="mt-3 max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">Zorgvuldig, niet schreeuwerig</h2>
        <div className="mt-10 grid gap-4 sm:grid-cols-2">
          {PROMISES.map(([title, text]) => (
            <div key={title} className="reveal rounded-2xl border border-white/10 p-6">
              <h3 className="flex items-center gap-2 font-semibold">
                <span aria-hidden className="h-2 w-2 rounded-full bg-mint" />
                {title}
              </h3>
              <p className="mt-2 text-white/60">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="prijzen" className="scroll-mt-20 border-y border-white/10 bg-white/[0.02]">
        <div className="mx-auto max-w-6xl px-4 py-24">
          <p className="text-sm font-semibold tracking-[0.14em] text-mint uppercase">Prijzen</p>
          <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Eenvoudig per maand</h2>
          <p className="mt-3 text-white/60">Exclusief btw. Begin met een gratis merkscan, dan weet je wat er speelt.</p>
          <div className="mt-10 grid gap-6 md:grid-cols-2">
            {PLANS.map((p, i) => (
              <div
                key={p.id}
                className={`reveal relative flex flex-col rounded-3xl border p-8 ${i === 1 ? "border-mint/50 bg-gradient-to-b from-mint/10 to-panel" : "border-white/10 bg-panel"}`}
              >
                <h3 className="text-xl font-semibold">{p.name}</h3>
                <p className="mt-1 text-sm text-white/60">{p.summary}</p>
                <p className="mt-6">
                  <span className="text-5xl font-bold tracking-tight tabular-nums">€{p.priceEur}</span>
                  <span className="text-white/50"> / maand</span>
                </p>
                <ul className="mt-8 flex-1 space-y-3 text-sm text-white/75">
                  {p.features.map((f) => (
                    <li key={f} className="flex gap-3">
                      <span aria-hidden className="text-mint">✓</span>
                      {f}
                    </li>
                  ))}
                </ul>
                <Link href={`/gratis-scan?plan=${p.id}`} className={`mt-8 justify-center ${i === 1 ? primary : secondary}`}>
                  Begin met een gratis scan
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-4 py-24">
        <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Veelgestelde vragen</h2>
        <div className="mt-8 divide-y divide-white/10 border-y border-white/10">
          {FAQ.map(([q, a]) => (
            <details key={q} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium [&::-webkit-details-marker]:hidden">
                {q}
                <span aria-hidden className="text-xl text-mint transition group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 text-white/60">{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="px-4 pb-24">
        <div className="glow mx-auto max-w-6xl rounded-3xl border border-white/10 bg-panel px-6 py-16 text-center sm:px-12">
          <h2 className="text-4xl font-bold tracking-tight sm:text-5xl">
            Protect what&apos;s real<span className="text-mint">.</span>
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-white/60">Ontdek gratis wat er rond jouw merk online staat. Geen verplichtingen.</p>
          <Link href="/gratis-scan" className={`mt-8 ${primary}`}>
            Vraag een gratis merkscan aan <span aria-hidden>→</span>
          </Link>
        </div>
      </section>
    </main>
  );
}
