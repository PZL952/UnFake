"use client";

import { HOME } from "../../content/home";
import type { Locale } from "../../i18n";
import { useInView, useStepper } from "./hooks";
import { ExampleTag, Status, surface } from "./parts";

/** Node positions (percent of the stage) around the central domain. */
const POS: [number, number][] = [
  [17, 18],
  [83, 16],
  [88, 62],
  [50, 90],
  [12, 70],
];

/** One suspicious domain in the middle; related domains appear one by one, each with the signal that links them. */
export function DomainNetwork({ locale }: { locale: Locale }) {
  const t = HOME[locale].stories;
  const n = t.network;
  const [ref, inView, seen] = useInView<HTMLDivElement>();
  const { i: cycle } = useStepper(1000, 14000, inView);
  const d = (k: number) => ({ animationDelay: `${600 + k * 650}ms` });

  return (
    <div ref={ref} className={`rounded-[20px] bg-panel p-4 sm:p-8 lg:rounded-[24px] ${seen ? "uf-on" : ""}`}>
      <div className="mb-2">
        <ExampleTag>{t.example}</ExampleTag>
      </div>

      {/* Stage (tablet and up) */}
      <div key={`s${cycle}`} className="relative hidden aspect-[16/10] sm:block">
        <svg aria-hidden className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
          {POS.map(([x, y], k) => (
            <line
              key={`${x}-${y}`}
              x1="50"
              y1="48"
              x2={x}
              y2={y}
              stroke="currentColor"
              className="uf-in text-alert/45"
              strokeWidth="1.2"
              strokeDasharray="3 3"
              vectorEffect="non-scaling-stroke"
              style={d(k)}
            />
          ))}
        </svg>
        <div className="absolute top-[48%] left-1/2 -translate-x-1/2 -translate-y-1/2">
          <div className={`${surface} relative px-4 py-3 text-center ring-2 ring-alert/60`}>
            <p className="text-[13.5px] font-[620]">{n.center}</p>
            <Status tone="alert" className="mt-0.5 text-alert">
              {locale === "nl" ? "Nep-webshop" : "Fake website"}
            </Status>
          </div>
        </div>
        {n.nodes.map(([domain, signal], k) => (
          <div key={domain} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${POS[k]?.[0]}%`, top: `${POS[k]?.[1]}%` }}>
            <div className={`${surface} uf-in px-3 py-2`} style={d(k)}>
              <p className="text-[12.5px] font-[600] whitespace-nowrap">{domain}</p>
              <p className="text-[11.5px] whitespace-nowrap text-muted">{signal}</p>
            </div>
          </div>
        ))}
      </div>

      {/* List (phones) */}
      <div key={`l${cycle}`} className="sm:hidden">
        <div className={`${surface} px-4 py-3 ring-2 ring-alert/60`}>
          <p className="text-[14px] font-[620]">{n.center}</p>
          <Status tone="alert" className="text-alert">
            {locale === "nl" ? "Nep-webshop" : "Fake website"}
          </Status>
        </div>
        <ul className="ml-5 border-l border-dashed border-alert/50 pt-2">
          {n.nodes.map(([domain, signal], k) => (
            <li key={domain} className="uf-in relative py-1.5 pl-5" style={d(k)}>
              <span aria-hidden className="absolute top-1/2 left-0 w-4 border-t border-dashed border-alert/50" />
              <div className={`${surface} px-3 py-2`}>
                <p className="text-[13px] font-[600]">{domain}</p>
                <p className="text-[12px] text-muted">{signal}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
