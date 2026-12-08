/** Public-site tokens as class strings. Rules and measurements: DESIGN.md. */
const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";
const base = `inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[12px] font-[580] tracking-[-0.01em] transition-colors ${focus}`;

export const btn = {
  /** Ink button: every primary action. */
  primary: `${base} h-12 bg-ink px-6 text-[15px] text-white hover:bg-[#2a2c2b]`,
  /** White button with a ring. */
  secondary: `${base} h-12 bg-white px-6 text-[15px] text-ink ring-1 ring-line hover:ring-ink/40`,
  /** Ink pill for the header. */
  nav: `inline-flex h-10 items-center justify-center whitespace-nowrap rounded-full bg-ink px-4 text-[14px] font-[580] text-white transition-colors hover:bg-[#2a2c2b] ${focus}`,
  /** Plain text link with an underline. */
  text: `inline-flex items-center gap-1.5 font-[540] text-ink underline decoration-ink/25 underline-offset-[5px] transition-colors hover:decoration-ink ${focus}`,
};

export const container = "mx-auto w-full max-w-[1200px] px-5 sm:px-8 xl:px-0";
export const grid12 = "grid grid-cols-1 gap-x-8 lg:grid-cols-12";
/** Vertical rhythm between sections: 72 / 96 / 128 px. */
export const section = "py-[72px] sm:py-24 lg:py-32";
export const h2 = "t-h2";
export const lead = "t-lead";
/** Small grey text: captions, sources, step labels. */
export const note = "text-[13.5px] leading-[1.45] text-muted";
/** Grey panel holding imagery or grouped content. */
export const panel = "rounded-[20px] bg-panel lg:rounded-[24px]";
