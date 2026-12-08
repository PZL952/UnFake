import type { ReactNode } from "react";
import type { SolutionKey } from "../i18n";

const svg = (d: ReactNode, className = "h-5 w-5") => (
  <svg aria-hidden viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    {d}
  </svg>
);

/** One consistent line-icon set for the public site. */
export const ICONS: Record<SolutionKey | "unauthorized", ReactNode> = {
  fakeWebsites: svg(<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18M7 6.5h.01M10 6.5h.01" /><path d="m9.5 13 5 5M14.5 13l-5 5" /></>),
  counterfeits: svg(<><path d="M20 7.5 12 3 4 7.5v9L12 21l8-4.5z" /><path d="M4 7.5 12 12l8-4.5M12 12v9" /></>),
  impersonation: svg(<><circle cx="9" cy="8" r="3.5" /><path d="M3 20c0-3.3 2.7-6 6-6 1.3 0 2.5.4 3.5 1.1" /><path d="m15 15 6 6M21 15l-6 6" /></>),
  advertising: svg(<><path d="M3 10v4a1 1 0 0 0 1 1h2l5 4V5L6 9H4a1 1 0 0 0-1 1z" /><path d="M16 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /></>),
  domains: svg(<><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z" /></>),
  marketplaces: svg(<><path d="M4 9h16l-1 11H5z" /><path d="M8 9V7a4 4 0 0 1 8 0v2" /></>),
  unauthorized: svg(<><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="2" /><path d="m21 16-5-5-9 9" /></>),
};

export const Check = ({ className = "h-4 w-4" }: { className?: string }) => svg(<path d="m5 12.5 4.5 4.5L19 7.5" />, className);
export const ArrowRight = ({ className = "h-4 w-4" }: { className?: string }) => svg(<path d="M5 12h14M13 6l6 6-6 6" />, className);
export const ChevronDown = ({ className = "h-4 w-4" }: { className?: string }) => svg(<path d="m6 9 6 6 6-6" />, className);
