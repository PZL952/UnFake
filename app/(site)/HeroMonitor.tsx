/**
 * Animated illustration for the hero. Every name in it is made up ("jouwmerk") and it says so:
 * it shows the steps a finding goes through, not real results.
 */
const ROWS = [
  ["jouwmerk-outlet.shop", "Lookalike-domein"],
  ["jouwmerk-sale.nl", "Nieuw geregistreerd"],
  ["modestore-24.com", "Nep-webshop, gedeelde shop-kit"],
  ["Jouwmerk knuffel −70%", "Marketplace-listing"],
] as const;

const STAGES = [
  ["Gevonden", "bg-sky-400/15 text-sky-300 ring-sky-400/30"],
  ["Beoordeeld", "bg-amber-400/15 text-amber-200 ring-amber-400/30"],
  ["Jouw akkoord", "bg-white/10 text-white ring-white/25"],
  ["Offline ✓", "bg-mint/15 text-mint ring-mint/40"],
] as const;

const CYCLE = 12; // seconds for all four stages
const STEP = CYCLE / STAGES.length;

export function HeroMonitor() {
  return (
    <figure className="relative">
      <div aria-hidden className="absolute -inset-6 rounded-[2rem] bg-mint/10 blur-3xl" />
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-panel shadow-2xl shadow-black/50">
        <div className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
          <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
          <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
          <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
          <span className="ml-3 text-sm font-semibold">
            unfake<span className="text-mint">.</span> <span className="font-normal text-white/50">monitor</span>
          </span>
          <span className="ml-auto flex items-center gap-1.5 text-xs text-white/50">
            <span className="blink h-1.5 w-1.5 rounded-full bg-mint" /> scant
          </span>
        </div>
        <div className="relative">
          <div aria-hidden className="sweep pointer-events-none absolute inset-x-0 top-0 h-1/4 bg-gradient-to-b from-transparent via-mint/10 to-transparent" />
          <ul>
            {ROWS.map(([name, kind], row) => (
              <li key={name} className="flex items-center gap-3 border-b border-white/5 px-4 py-3.5 last:border-0">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/5 text-xs text-white/50">{row + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-mono text-sm">{name}</p>
                  <p className="text-xs text-white/45">{kind}</p>
                </div>
                <span className="grid justify-items-end">
                  {STAGES.map(([label, tone], s) => (
                    <span
                      key={label}
                      data-stage={s}
                      // Each row runs the same cycle, shifted so the rows are never all in the same stage.
                      style={{ animationDelay: `-${CYCLE + s * STEP + row * 1.4}s` }}
                      className={`stage [grid-area:1/1] rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap ring-1 ring-inset ${tone}`}
                    >
                      {label}
                    </span>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <figcaption className="mt-3 text-center text-xs text-white/40">Illustratie met verzonnen voorbeelden</figcaption>
    </figure>
  );
}
