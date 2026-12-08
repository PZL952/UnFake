import type { ReactNode } from "react";
import { container, grid12, h2, lead, section } from "./styles";

/**
 * Section shell with the compositions from DESIGN.md:
 * - "split": heading and intro in the left 5 columns, content in columns 7-12 (`reverse` swaps sides);
 * - "head": heading left, intro right, top-aligned, content full width below;
 * - "center": centred heading and intro, content full width below.
 */
export function Section({
  id,
  title,
  intro,
  children,
  layout = "head",
  reverse = false,
  aside,
  tone = "white",
}: {
  id?: string;
  title: ReactNode;
  intro?: ReactNode;
  children?: ReactNode;
  layout?: "split" | "head" | "center";
  reverse?: boolean;
  /** Extra content under the heading in a split (steps, list, link). */
  aside?: ReactNode;
  tone?: "white" | "panel";
}) {
  const bg = tone === "panel" ? "bg-panel" : "";
  if (layout === "split") {
    return (
      <section id={id} className={`scroll-mt-16 ${bg}`}>
        <div className={`${container} ${section} ${grid12} items-start gap-y-12`}>
          <div className={`lg:col-span-5 ${reverse ? "lg:order-2 lg:col-start-8" : ""}`}>
            <h2 className={h2}>{title}</h2>
            {intro && <div className={`${lead} mt-5 max-w-[36rem]`}>{intro}</div>}
            {aside && <div className="mt-10">{aside}</div>}
          </div>
          <div className={`${reverse ? "lg:order-1 lg:col-span-6 lg:col-start-1" : "lg:col-span-6 lg:col-start-7"}`}>{children}</div>
        </div>
      </section>
    );
  }
  const center = layout === "center";
  return (
    <section id={id} className={`scroll-mt-16 ${bg}`}>
      <div className={`${container} ${section}`}>
        {center ? (
          <header className="mx-auto max-w-[46rem] text-center">
            <h2 className={h2}>{title}</h2>
            {intro && <div className={`${lead} mx-auto mt-5 max-w-[36rem]`}>{intro}</div>}
          </header>
        ) : (
          <header className={`${grid12} items-start gap-y-5`}>
            <h2 className={`${h2} lg:col-span-7`}>{title}</h2>
            {intro && <div className={`${lead} lg:col-span-5 lg:pt-2`}>{intro}</div>}
          </header>
        )}
        <div className="mt-12 lg:mt-16">{children}</div>
      </div>
    </section>
  );
}
