import type { ReactNode } from "react";
import { container, grid12, h2, lead, note, section } from "./styles";

/**
 * Editorial section: a narrow left column with a mono index and the heading, content to the right. Used for most
 * home and solution sections so the page reads as one document instead of stacked templates.
 */
export function Section({
  id,
  index,
  label,
  title,
  intro,
  children,
  tone = "paper",
  wide = false,
  footer,
}: {
  id?: string;
  index?: string;
  label?: string;
  title: ReactNode;
  intro?: ReactNode;
  children?: ReactNode;
  tone?: "paper" | "white" | "dark";
  /** Heading above full-width content instead of beside it. */
  wide?: boolean;
  /** Full-width block below the section body. */
  footer?: ReactNode;
}) {
  const bg = tone === "dark" ? "bg-charcoal text-white" : tone === "white" ? "bg-white" : "";
  const muted = tone === "dark" ? "text-white/60" : "";
  return (
    <section id={id} className={`scroll-mt-16 border-t ${tone === "dark" ? "border-charcoal" : "border-line"} ${bg}`}>
      <div className={`${container} ${section}`}>
        <div className={grid12}>
          <header className={wide ? "lg:col-span-8" : "lg:col-span-4"}>
            {(index || label) && (
              <p className={`${note} ${muted}`}>
                {index && <span className={tone === "dark" ? "text-mint" : "text-brand"}>{index}</span>}
                {index && label && <span aria-hidden> / </span>}
                {label}
              </p>
            )}
            <h2 className={`${h2} mt-4`}>{title}</h2>
            {intro && <div className={`${lead} ${muted} mt-5 max-w-[34rem]`}>{intro}</div>}
          </header>
          {!wide && <div className="mt-12 lg:col-span-7 lg:col-start-6 lg:mt-1">{children}</div>}
        </div>
        {wide && <div className="mt-14 lg:mt-16">{children}</div>}
        {footer}
      </div>
    </section>
  );
}
