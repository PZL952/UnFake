import Link from "next/link";
import { PLANS } from "@/lib/site";

export const metadata = { title: { absolute: "Unfake – merkbescherming tegen nep-webshops" } };

const STEPS = [
  ["Ontdekken", "We zoeken continu naar lookalike-domeinen, nieuw geregistreerde domeinen, zoekresultaten met je merknaam en marketplace-listings."],
  ["Beoordelen", "Elke vondst wordt bekeken: eerst met vaste regels (domeinleeftijd, webshop-kenmerken, gedeelde shop-kits), daarna door een mens. Echte resellers vallen af."],
  ["Jij beslist", "Je ziet per zaak het bewijs in je portaal. Pas als jij akkoord geeft, ondernemen we actie."],
  ["Wij handelen af", "We dienen klachten in bij hosting, registrar of platform, volgen ze op en controleren of de site echt offline is."],
] as const;

const SOURCES = [
  ["Nep-webshops", "Shops die jouw producten met grote kortingen 'verkopen', vaak met een domeinnaam waarin je merk niet eens voorkomt."],
  ["Lookalike-domeinen", "Tikfouten, andere extensies en combinaties als jouwmerk-outlet.shop, ook direct na registratie."],
  ["Zoekmachines", "Google-resultaten op je merknaam met woorden als sale, outlet en korting, in Nederland en België."],
  ["Marketplaces", "Listings op onder meer bol en Amazon met je merknaam, zonder ze te scrapen achter een login."],
] as const;

const PROMISES = [
  "Een vondst is geen beschuldiging. We melden feiten, geen conclusies, en onderscheiden echte resellers van nep.",
  "Er gaat nooit iets automatisch de deur uit: elke klacht wordt door ons opgesteld en pas ingediend na jouw akkoord.",
  "We beloven geen verwijdering die we niet kunnen garanderen. Een zaak staat pas op 'verwijderd' als we dat zelf hebben gecontroleerd.",
  "AI gebruiken we hooguit als hulpmiddel. De beoordeling ligt bij mensen.",
] as const;

const FAQ = [
  ["Wat krijg ik bij een gratis merkscan?", "We scannen je merk eenmalig op lookalike-domeinen, nep-webshops en verdachte zoekresultaten en sturen je een overzicht van wat we vonden, inclusief wat er níet verdacht is."],
  ["Hoe snel hoor ik iets?", "We bekijken elke aanvraag zelf, dus niet automatisch. Meestal hoor je binnen een paar werkdagen van ons."],
  ["Wat hebben jullie van mij nodig om takedowns te doen?", "Een schriftelijke machtiging om namens je merk op te treden, plus je merkregistratie. Die leggen we vast voordat we iets indienen."],
  ["Wat als een gevonden shop een echte reseller is?", "Dan blijft hij buiten de zaken. Je kunt je geautoriseerde verkopers aan ons doorgeven, zodat ze niet opnieuw opduiken."],
] as const;

export default function Home() {
  return (
    <main>
      <section className="mx-auto max-w-5xl px-4 pt-20 pb-16">
        <p className="text-sm font-medium tracking-wide text-brand uppercase">Protect what&apos;s real</p>
        <h1 className="mt-3 max-w-3xl text-4xl leading-tight sm:text-5xl">Nep-webshops verkopen jouw merk. Wij halen ze offline.</h1>
        <p className="mt-6 max-w-2xl text-lg text-stone-600">
          Unfake is merkbescherming als dienst voor merken en webshops in Nederland en België. We vinden nep-webshops, lookalike-domeinen en
          misbruik van je merknaam, en handelen de takedowns af. Jij houdt de regie.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/gratis-scan" className="rounded-md bg-brand px-5 py-2.5 font-medium text-white hover:bg-brand-dark">Vraag een gratis merkscan aan</Link>
          <Link href="#hoe-het-werkt" className="rounded-md border border-stone-300 px-5 py-2.5 font-medium text-stone-800 hover:bg-stone-50">Hoe het werkt</Link>
        </div>
      </section>

      <section className="border-y border-stone-200 bg-stone-50">
        <div className="mx-auto max-w-5xl px-4 py-16">
          <h2 className="text-2xl">Wat we voor je in de gaten houden</h2>
          <div className="mt-8 grid gap-6 sm:grid-cols-2">
            {SOURCES.map(([title, text]) => (
              <div key={title}>
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-1 text-stone-600">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="hoe-het-werkt" className="mx-auto max-w-5xl scroll-mt-8 px-4 py-16">
        <h2 className="text-2xl">Hoe het werkt</h2>
        <ol className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(([title, text], i) => (
            <li key={title} className="rounded-lg border border-stone-200 p-5">
              <span className="text-sm font-semibold text-brand">{i + 1}</span>
              <h3 className="mt-1 font-semibold">{title}</h3>
              <p className="mt-2 text-sm text-stone-600">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="border-y border-stone-200 bg-stone-50">
        <div className="mx-auto max-w-5xl px-4 py-16">
          <h2 className="text-2xl">Zorgvuldig, niet schreeuwerig</h2>
          <ul className="mt-6 max-w-3xl space-y-3 text-stone-700">
            {PROMISES.map((p) => (
              <li key={p} className="flex gap-3">
                <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                <span>{p}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="prijzen" className="mx-auto max-w-5xl scroll-mt-8 px-4 py-16">
        <h2 className="text-2xl">Prijzen</h2>
        <p className="mt-2 text-stone-600">Per maand, exclusief btw. Begin met een gratis merkscan, dan weet je wat er speelt.</p>
        <div className="mt-8 grid gap-6 md:grid-cols-2">
          {PLANS.map((p) => (
            <div key={p.id} className="flex flex-col rounded-lg border border-stone-200 p-6">
              <h3 className="text-lg font-semibold">{p.name}</h3>
              <p className="mt-1 text-sm text-stone-600">{p.summary}</p>
              <p className="mt-4">
                <span className="text-4xl font-semibold tabular-nums">€{p.priceEur}</span>
                <span className="text-stone-500"> / maand</span>
              </p>
              <ul className="mt-6 flex-1 space-y-2 text-sm text-stone-700">
                {p.features.map((f) => (
                  <li key={f} className="flex gap-2">
                    <span aria-hidden className="text-brand">✓</span>
                    {f}
                  </li>
                ))}
              </ul>
              <Link href={`/gratis-scan?plan=${p.id}`} className="mt-6 rounded-md border border-brand px-4 py-2 text-center font-medium text-brand hover:bg-brand hover:text-white">
                Begin met een gratis scan
              </Link>
            </div>
          ))}
        </div>
      </section>

      <section className="border-t border-stone-200 bg-stone-50">
        <div className="mx-auto max-w-3xl px-4 py-16">
          <h2 className="text-2xl">Veelgestelde vragen</h2>
          <dl className="mt-6 space-y-6">
            {FAQ.map(([q, a]) => (
              <div key={q}>
                <dt className="font-semibold">{q}</dt>
                <dd className="mt-1 text-stone-600">{a}</dd>
              </div>
            ))}
          </dl>
          <Link href="/gratis-scan" className="mt-10 inline-block rounded-md bg-brand px-5 py-2.5 font-medium text-white hover:bg-brand-dark">Vraag een gratis merkscan aan</Link>
        </div>
      </section>
    </main>
  );
}
