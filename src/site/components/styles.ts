/**
 * Public-site design system. Restrained on purpose: paper background, charcoal type, hairline rules (border-line),
 * green only for primary actions. Small radius, no shadows, no gradients.
 */
const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

export const btn = {
  primary: `inline-flex items-center justify-center gap-2 rounded-[5px] bg-brand px-5 py-3 text-[15px] font-medium text-white transition-colors hover:bg-brand-dark ${focus}`,
  secondary: `inline-flex items-center justify-center gap-2 rounded-[5px] border border-charcoal/25 px-5 py-3 text-[15px] font-medium text-charcoal transition-colors hover:border-charcoal ${focus}`,
  /** On charcoal sections. */
  light: `inline-flex items-center justify-center gap-2 rounded-[5px] border border-white/30 px-5 py-3 text-[15px] font-medium text-white transition-colors hover:border-white ${focus}`,
  text: `inline-flex items-center gap-1.5 font-medium text-charcoal underline decoration-charcoal/25 underline-offset-[5px] transition-colors hover:decoration-charcoal ${focus}`,
};

/** 12-column layout container. */
export const container = "mx-auto w-full max-w-[1200px] px-5 sm:px-8";
export const grid12 = "grid grid-cols-1 gap-x-8 lg:grid-cols-12";

/** Section rhythm. */
export const section = "py-20 sm:py-24 lg:py-28";
export const h2 = "heading text-[2rem] sm:text-[2.5rem] lg:text-[2.75rem]";
export const lead = "text-lg leading-[1.6] text-muted";
/** Mono annotation: section index, sources, technical facts. */
export const note = "fmono text-[13px] leading-relaxed text-muted";
