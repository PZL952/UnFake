import type { ReactNode } from "react";

const svg = (d: ReactNode, className = "h-5 w-5") => (
  <svg aria-hidden viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    {d}
  </svg>
);

export const ArrowRight = ({ className = "h-4 w-4" }: { className?: string }) => svg(<path d="M5 12h14M13 6l6 6-6 6" />, className);
export const ChevronDown = ({ className = "h-4 w-4" }: { className?: string }) => svg(<path d="m6 9 6 6 6-6" />, className);
export const Check = ({ className = "h-4 w-4" }: { className?: string }) => svg(<path d="m5 12.5 4.5 4.5L19 7.5" />, className);
