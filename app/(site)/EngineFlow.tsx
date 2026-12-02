/**
 * "Hoe het werkt" visual: what the engine does automatically and where people take over.
 * Every line must match what the product does today (sources in src/discovery, review in /ops, approval in /portal,
 * daily re-check in src/ops/recheck.ts). Rendered inside .light-zone, so the dark engine card uses literal colours.
 */
type Node = { kicker: string; title: string; items: string[]; who: "engine" | "human" };

const NODES: Node[] = [
  { kicker: "Bronnen", title: "Waar we zoeken", items: ["Nieuwe en lookalike-domeinen", "Google en Google Shopping", "Marketplaces wereldwijd", "Instagram, Facebook, TikTok", "Je eigen productfoto's"], who: "engine" },
  { kicker: "Unfake-engine", title: "Regels en AI beoordelen elke vondst", items: ["Domeinleeftijd en registratie", "Webshop-kenmerken en gedeelde shop-kits", "Prijs naast jouw prijslijst", "AI-beoordeling met uitleg", "Score van 0 tot 100"], who: "engine" },
  { kicker: "Analist", title: "Een mens controleert", items: ["Echte resellers vallen af", "Bewijs vastgelegd: screenshot en SHA-256", "Klacht voorbereid per platform"], who: "human" },
  { kicker: "Jij", title: "Akkoord in je portaal", items: ["Bewijs per zaak", "Akkoord met één vinkje", "Niets gaat zonder jou de deur uit"], who: "human" },
  { kicker: "Actie", title: "Melden en controleren", items: ["Bij platform, host of registrar", "Dagelijkse hercontrole", "Pas 'verwijderd' als het echt weg is"], who: "human" },
];

const Arrow = () => (
  <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

export function EngineFlow() {
  return (
    <div className="mt-12">
      {/* Lanes: which part is automatic and where people decide (desktop). */}
      <div aria-hidden className="mb-3 hidden grid-cols-5 gap-4 text-xs font-semibold tracking-[0.12em] uppercase lg:grid">
        <div className="col-span-2 flex items-center gap-2 border-b-2 border-mint pb-2 text-mint">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-mint opacity-60 motion-reduce:hidden" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-mint" />
          </span>
          Automatisch · de engine zoekt dag en nacht
        </div>
        <div className="col-span-3 border-b-2 border-white/25 pb-2 text-white/60">Mensen · elke vondst beoordeeld, niets zonder jouw akkoord</div>
      </div>
      <ol className="grid gap-4 lg:grid-cols-5">
        {NODES.map((n, i) => {
          const engine = i === 1;
          return (
            <li key={n.kicker} className="reveal relative flex flex-col">
              <div
                className={`flex h-full flex-col rounded-2xl border p-5 ${engine ? "border-[#7ee2aa66] bg-[#0c0d0c] text-[#ffffff] shadow-xl shadow-black/20" : "border-white/10 bg-panel"}`}
              >
                <p className={`flex items-center justify-between text-xs font-semibold tracking-[0.12em] uppercase ${engine ? "text-[#7ee2aa]" : "text-mint"}`}>
                  <span>
                    {i + 1} · {n.kicker}
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] tracking-normal normal-case lg:hidden ${engine ? "bg-[#7ee2aa1f]" : "bg-mint/10"}`}>
                    {n.who === "engine" ? "automatisch" : "mens"}
                  </span>
                </p>
                <h3 className="mt-3 font-semibold leading-snug">{n.title}</h3>
                <ul className={`mt-4 space-y-2 text-sm ${engine ? "text-[#ffffffb3]" : "text-white/65"}`}>
                  {n.items.map((it) => (
                    <li key={it} className="flex gap-2">
                      <span aria-hidden className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full ${engine ? "bg-[#7ee2aa]" : "bg-mint/60"}`} />
                      {it}
                    </li>
                  ))}
                </ul>
              </div>
              {i < NODES.length - 1 && (
                <span
                  aria-hidden
                  className="z-10 mx-auto -my-1 grid h-8 w-8 rotate-90 place-items-center rounded-full border border-white/10 bg-panel text-mint lg:absolute lg:top-1/2 lg:-right-[1.15rem] lg:m-0 lg:-translate-y-1/2 lg:rotate-0"
                >
                  <Arrow />
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <p className="mt-6 text-sm text-white/55">
        Software zoekt en sorteert, mensen beslissen. De AI-beoordeling is advies; een vondst wordt pas een zaak als een analist hem heeft
        bekeken.
      </p>
    </div>
  );
}
