import Link from "next/link";
import type { ReactNode } from "react";
import { ENTERPRISE, PLANS } from "@/lib/site";
import { EngineFlow } from "./EngineFlow";
import { HeroMonitor } from "./HeroMonitor";

export const metadata = { title: { absolute: "Unfake – Protect what's real" }, alternates: { canonical: "/" } };

const icon = (d: ReactNode) => (
  <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    {d}
  </svg>
);

const STAKES = [
  ["Omzetverlies", "Klanten kopen bij een nep-webshop of een onbevoegde verkoper in plaats van bij jou."],
  ["Reputatieschade", "Wie bij een nep-webshop bestelt en niets of rommel krijgt, legt de schuld vaak bij jouw merk."],
  ["Jouw marketing, hun omzet", "Ze gebruiken je naam, je foto's en je bekendheid. Hoe meer je adverteert, hoe aantrekkelijker je merk voor ze wordt."],
  ["Verloren tijd", "Zelf zoeken, bewijs verzamelen en melden kost uren per geval. Tijd die je liever in je bedrijf steekt."],
] as const;

/** Public figures only; each one is checked against its source (see PR description). */
const FACTS = [
  ["€99 mld", "aan namaakproducten in de import van de EU: 4,7% van alles wat binnenkomt", "OECD en EUIPO, 2025"],
  ["58%", "van de namaak die naar de EU gaat, komt per post binnen", "OECD en EUIPO, 2025"],
  ["112 mln", "namaakproducten onderschept in de EU in 2024", "Europese Commissie, 2025"],
  ["+60%", "fraudemeldingen in Nederland in 2025: ruim 100.000 in één jaar", "Fraudehelpdesk, 2026"],
] as const;

const THREATS = [
  [icon(<><path d="M3 9h18l-1.5 10.5a1 1 0 0 1-1 .5H5.5a1 1 0 0 1-1-.5z" /><path d="M8 9V7a4 4 0 0 1 8 0v2" /></>), "Nep-webshops", "Shops die jouw producten met grote kortingen 'verkopen', vaak met een domeinnaam waarin je merk niet eens voorkomt."],
  [icon(<><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z" /></>), "Lookalike-domeinen", "Tikfouten, andere extensies en combinaties als jouwmerk-outlet.shop, ook direct na registratie."],
  [icon(<><path d="M4 7h16v13H4z" /><path d="M4 7l2-4h12l2 4M9 11h6" /></>), "Namaak en verdachte listings", "Aanbiedingen van je producten op marketplaces, van bol tot AliExpress, die niet van jou of je resellers komen."],
  [icon(<><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="2" /><path d="m21 16-5-5-9 9" /></>), "Gestolen productfoto's", "Webshops en listings die jouw officiële productfoto's gebruiken om vertrouwd over te komen."],
  [icon(<><circle cx="9" cy="8" r="3.5" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.5a3.5 3.5 0 0 1 0 7M21 20c0-2.6-1.6-4.8-4-5.6" /></>), "Nepaccounts op social media", "Accounts en berichten die je merk met 'sale' of 'korting' aanbieden op Instagram, Facebook en TikTok."],
  [icon(<><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>), "Misbruik in zoekresultaten", "Google-resultaten op je merknaam met woorden als sale, outlet en korting, in Nederland en België."],
] as const;

const PLATFORMS = [
  ["Zoekmachines", ["Google", "Google Shopping", "Google Afbeeldingen"]],
  ["Marketplaces in Nederland en België", ["bol", "Amazon", "Marktplaats", "2dehands", "Vinted"]],
  ["Marketplaces wereldwijd", ["AliExpress", "Alibaba", "Temu", "DHgate", "eBay", "Etsy", "Wish", "Shein"]],
  ["Social media", ["Instagram", "Facebook", "TikTok"]],
  ["Domeinnamen", ["Nieuw geregistreerde domeinen wereldwijd", "Tikfout- en lookalike-domeinen"]],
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
              Wij vinden nep-webshops, lookalike-domeinen en misbruik van je merknaam, in Nederland en België en wereldwijd op marketplaces, social media en domeinnamen. En we handelen de takedowns af. Jij
              houdt de regie.
            </p>
            <form action="/gratis-scan" method="get" className="mt-9 flex max-w-xl flex-col gap-2 rounded-2xl border border-white/15 bg-white/5 p-2 sm:flex-row sm:rounded-full">
              <label htmlFor="hero-website" className="sr-only">Website van je merk</label>
              <input
                id="hero-website"
                name="website"
                required
                maxLength={300}
                placeholder="jouwmerk.nl"
                autoComplete="url"
                className="mt-0 min-w-0 flex-1 rounded-full border-0 bg-transparent px-4 py-3 text-base text-white shadow-none placeholder:text-white/40 focus:ring-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
              />
              <button type="submit" className={`justify-center ${primary}`}>
                Scan mijn merk <span aria-hidden>→</span>
              </button>
            </form>
            <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-white/55">
              <span>Gratis en vrijblijvend</span>
              <span>Geen betaalgegevens nodig</span>
              <Link href="#hoe-het-werkt" className="text-white/75 underline decoration-white/25 underline-offset-4 hover:text-white">Hoe het werkt</Link>
            </p>
          </div>
          <div className="rise [animation-delay:150ms]">
            <HeroMonitor />
          </div>
        </div>
      </section>

      {/* Content sections on a light background; hero, closing call to action and footer stay dark. */}
      <div className="light-zone">
      <section id="risico" className="scroll-mt-20 border-y border-white/10 bg-white/[0.02]">
        <div className="mx-auto max-w-6xl px-4 py-20 lg:py-24">
          <p className="text-sm font-semibold tracking-[0.14em] text-mint uppercase">Wat er op het spel staat</p>
          <h2 className="mt-3 max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">Jouw merk. Hun verdienmodel.</h2>
          <p className="mt-4 max-w-2xl text-lg text-white/65">
            Je investeert in je producten, je naam en je advertenties. Nep-webshops en kopieerders liften daar gratis op mee.
          </p>
          <div className="mt-12 grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
            <figure className="reveal relative flex flex-col justify-between overflow-hidden rounded-3xl bg-[#0c0d0c] p-8 text-[#ffffff] shadow-xl shadow-black/20 sm:p-10">
              <div aria-hidden className="absolute -top-24 -right-24 h-72 w-72 rounded-full bg-[#7ee2aa26] blur-3xl" />
              <div className="relative">
                <p className="text-sm font-semibold tracking-[0.14em] text-[#7ee2aa] uppercase">Omzetverlies door merkmisbruik</p>
                <p className="mt-4 text-7xl font-bold tracking-tight whitespace-nowrap text-[#7ee2aa] tabular-nums sm:text-8xl lg:text-7xl xl:text-8xl">
                  tot 15%
                </p>
                <p className="mt-3 text-2xl font-semibold">van je omzet</p>
              </div>
              <figcaption className="relative mt-10 text-lg leading-relaxed text-[#ffffffb3]">
                Elke klant die bij een nepshop bestelt, bestelt niet bij jou. En komt daarna vaak ook niet meer terug.
              </figcaption>
            </figure>
            <ol className="grid gap-x-10 sm:grid-cols-2">
              {STAKES.map(([title, text], i) => (
                <li key={title} className="reveal border-t border-white/10 py-6">
                  <p className="text-sm font-semibold text-mint tabular-nums">0{i + 1}</p>
                  <h3 className="mt-2 text-lg font-semibold">{title}</h3>
                  <p className="mt-2 leading-relaxed text-white/60">{text}</p>
                </li>
              ))}
            </ol>
          </div>
          <dl className="mt-16 grid gap-px overflow-hidden rounded-3xl border border-white/10 bg-white/10 sm:grid-cols-2 lg:grid-cols-4">
            {FACTS.map(([value, label, source]) => (
              <div key={value} className="reveal flex flex-col bg-panel p-6 sm:p-8">
                <dt className="order-2 mt-2 flex-1 leading-relaxed text-white/70">{label}</dt>
                <dd className="order-1 text-4xl font-bold tracking-tight whitespace-nowrap text-mint tabular-nums sm:text-5xl lg:text-4xl xl:text-5xl">{value}</dd>
                <dd className="order-3 mt-5 text-xs font-medium tracking-wide text-white/45 uppercase">{source}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section id="dekking" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-24">
        <p className="text-sm font-semibold tracking-[0.14em] text-mint uppercase">Detect · Stop · Protect</p>
        <h2 className="mt-3 max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">Wat we aanpakken, en waar</h2>
        <div className="mt-12 grid gap-12 lg:grid-cols-2 lg:gap-16">
          <ul className="grid content-start gap-x-8 gap-y-7 sm:grid-cols-2 lg:grid-cols-1">
            {THREATS.map(([ic, title, text]) => (
              <li key={title} className="reveal flex gap-4">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-mint/10 text-mint">{ic}</span>
                <div>
                  <h3 className="font-semibold">{title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-white/60">{text}</p>
                </div>
              </li>
            ))}
          </ul>
          <div className="reveal rounded-3xl border border-white/10 bg-panel p-6 sm:p-8">
            <h3 className="font-semibold">Waar we zoeken en melden</h3>
            <dl className="mt-6 space-y-6">
              {PLATFORMS.map(([group, names]) => (
                <div key={group}>
                  <dt className="text-xs font-semibold tracking-[0.12em] text-white/45 uppercase">{group}</dt>
                  <dd className="mt-2.5 flex flex-wrap gap-2">
                    {names.map((n) => (
                      <span key={n} className="rounded-lg border border-white/12 bg-white/[0.04] px-3 py-1.5 text-sm text-white/85">{n}</span>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-8 border-t border-white/10 pt-5 text-sm leading-relaxed text-white/50">
              We zoeken alleen in openbare pagina&apos;s, nooit achter een login. Meldingen doen we via de officiële kanalen van het platform, de
              hostingpartij of de registrar.
            </p>
          </div>
        </div>
      </section>

      <section id="hoe-het-werkt" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-24">
        <p className="text-sm font-semibold tracking-[0.14em] text-mint uppercase">Hoe het werkt</p>
        <h2 className="mt-3 max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">De Unfake-engine zoekt. Mensen beslissen.</h2>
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
        <EngineFlow />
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
        <h2 className="max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">Onze werkwijze</h2>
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
          <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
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
            <div className="reveal flex flex-col rounded-3xl border border-white/10 p-8 md:col-span-2 lg:col-span-1">
              <h3 className="text-xl font-semibold">{ENTERPRISE.name}</h3>
              <p className="mt-1 text-sm text-white/60">{ENTERPRISE.summary}</p>
              <p className="mt-6">
                <span className="text-4xl font-bold tracking-tight sm:text-5xl">Op aanvraag</span>
              </p>
              <ul className="mt-8 flex-1 space-y-3 text-sm text-white/75">
                {ENTERPRISE.features.map((f) => (
                  <li key={f} className="flex gap-3">
                    <span aria-hidden className="text-mint">✓</span>
                    {f}
                  </li>
                ))}
              </ul>
              <Link href={`/gratis-scan?plan=${ENTERPRISE.id}`} className={`mt-8 justify-center ${secondary}`}>
                Neem contact op
              </Link>
            </div>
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

      </div>

      <section className="px-4 py-24">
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
