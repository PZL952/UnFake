import type { Locale } from "../i18n";

/**
 * Animated hero illustration. Every name in it is made up ("yourbrand") and it says so: it shows the stages a
 * finding goes through, not real results.
 */
const TEXT = {
  nl: {
    status: "scant",
    app: "monitor",
    caption: "Demonstratie met verzonnen voorbeelden",
    rows: [
      ["jouwmerk-outlet.shop", "Lookalike-domein"],
      ["jouwmerk-sale.nl", "Nieuw geregistreerd"],
      ["modestore-24.com", "Nep-webshop, gedeelde shop-kit"],
      ["Jouwmerk knuffel −70%", "Marketplace-listing"],
      ["@jouwmerk.outlet", "Social-media-account"],
    ],
    stages: ["Gevonden", "Onderzocht", "Jouw akkoord", "Gemeld"],
  },
  en: {
    status: "scanning",
    app: "monitor",
    caption: "Demonstration with fictitious examples",
    rows: [
      ["yourbrand-outlet.shop", "Lookalike domain"],
      ["yourbrand-sale.com", "Newly registered"],
      ["modestore-24.com", "Fake web shop, shared template"],
      ["Yourbrand plush −70%", "Marketplace listing"],
      ["@yourbrand.outlet", "Social media account"],
    ],
    stages: ["Detected", "Investigated", "Your approval", "Reported"],
  },
} as const;

const TONES = [
  "bg-sky-400/15 text-sky-300 ring-sky-400/30",
  "bg-amber-400/15 text-amber-200 ring-amber-400/30",
  "bg-white/10 text-white ring-white/25",
  "bg-mint/15 text-mint ring-mint/40",
];

const CYCLE = 12; // seconds for all four stages
const STEP = CYCLE / 4;

export function HeroMonitor({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  return (
    <figure className="relative">
      <div aria-hidden className="absolute -inset-6 rounded-[2rem] bg-mint/10 blur-3xl" />
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-panel shadow-2xl shadow-black/50">
        <div className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
          <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
          <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
          <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
          <span className="ml-3 text-sm font-semibold">
            unfake<span className="text-mint">.</span> <span className="font-normal text-white/55">{t.app}</span>
          </span>
          <span className="ml-auto flex items-center gap-1.5 text-xs text-white/55">
            <span className="blink h-1.5 w-1.5 rounded-full bg-mint" /> {t.status}
          </span>
        </div>
        <div className="relative">
          <div aria-hidden className="sweep pointer-events-none absolute inset-x-0 top-0 h-1/4 bg-gradient-to-b from-transparent via-mint/10 to-transparent" />
          <ul>
            {t.rows.map(([name, kind], row) => (
              <li key={name} className="flex items-center gap-3 border-b border-white/5 px-4 py-3.5 last:border-0">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/5 text-xs text-white/55">{row + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-mono text-sm">{name}</p>
                  <p className="text-xs text-white/55">{kind}</p>
                </div>
                <span className="grid justify-items-end">
                  {t.stages.map((label, s) => (
                    <span
                      key={label}
                      data-stage={s}
                      // Each row runs the same cycle, shifted so the rows are never all in the same stage.
                      style={{ animationDelay: `-${CYCLE + s * STEP + row * 1.4}s` }}
                      className={`stage [grid-area:1/1] rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap ring-1 ring-inset ${TONES[s]}`}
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
      <figcaption className="mt-3 text-center text-xs text-white/55">{t.caption}</figcaption>
    </figure>
  );
}
