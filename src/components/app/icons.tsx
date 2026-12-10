import type { ReactNode } from "react";

/** One line-icon set for the app: 16px grid, 1.5px stroke, round joins. Decorative: always aria-hidden. */
function I({ children, className = "size-4" }: { children: ReactNode; className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {children}
    </svg>
  );
}

type P = { className?: string };
export const IconOverview = (p: P) => <I {...p}><rect x="2" y="2" width="5" height="5" rx="1" /><rect x="9" y="2" width="5" height="5" rx="1" /><rect x="2" y="9" width="5" height="5" rx="1" /><rect x="9" y="9" width="5" height="5" rx="1" /></I>;
export const IconThreat = (p: P) => <I {...p}><path d="M8 1.75 14.25 13.5H1.75Z" /><path d="M8 6.25v3M8 11.5v.01" /></I>;
export const IconApproval = (p: P) => <I {...p}><rect x="2.25" y="2.25" width="11.5" height="11.5" rx="2" /><path d="m5.25 8.25 1.9 1.9 3.6-4.15" /></I>;
export const IconTakedown = (p: P) => <I {...p}><path d="M3 2.25h7l3 3V13.75H3Z" /><path d="M10 2.25v3h3M5.5 8.5h5M5.5 11h3" /></I>;
export const IconBrand = (p: P) => <I {...p}><path d="M2.25 8.75 7.5 3.5h5v5l-5.25 5.25a1 1 0 0 1-1.4 0L2.25 10.15a1 1 0 0 1 0-1.4Z" /><circle cx="10.25" cy="5.75" r=".75" /></I>;
export const IconReport = (p: P) => <I {...p}><path d="M2.5 13.5h11" /><path d="M4.5 11V7.5M8 11V4M11.5 11V9" /></I>;
export const IconTeam = (p: P) => <I {...p}><circle cx="6" cy="5.5" r="2.25" /><path d="M2 13c.5-2.2 2.1-3.5 4-3.5s3.5 1.3 4 3.5" /><path d="M10.5 3.6a2.2 2.2 0 0 1 0 3.9M12.25 9.9c.9.6 1.5 1.6 1.75 3.1" /></I>;
export const IconSettings = (p: P) => <I {...p}><circle cx="8" cy="8" r="2" /><path d="M8 1.75v1.5M8 12.75v1.5M14.25 8h-1.5M3.25 8h-1.5M12.4 3.6l-1.05 1.05M4.65 11.35 3.6 12.4M12.4 12.4l-1.05-1.05M4.65 4.65 3.6 3.6" /></I>;
export const IconQueue = (p: P) => <I {...p}><path d="M2.5 4h11M2.5 8h11M2.5 12h7" /></I>;
export const IconCase = (p: P) => <I {...p}><rect x="2" y="4.5" width="12" height="9" rx="1.5" /><path d="M5.75 4.5V3.25c0-.55.45-1 1-1h2.5c.55 0 1 .45 1 1V4.5M2 8.5h12" /></I>;
export const IconCustomers = (p: P) => <I {...p}><path d="M2.5 13.75V4.25l5.5-2 5.5 2v9.5" /><path d="M5.5 13.75v-3h5v3M5.5 6.5h1M9.5 6.5h1" /></I>;
export const IconProspect = (p: P) => <I {...p}><circle cx="7" cy="7" r="4.25" /><path d="m10.25 10.25 3.5 3.5" /></I>;
export const IconInbox = (p: P) => <I {...p}><path d="M2 9.5 3.75 3h8.5L14 9.5v3.25a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1Z" /><path d="M2 9.5h3.5l.75 1.5h3.5l.75-1.5H14" /></I>;
export const IconScan = (p: P) => <I {...p}><path d="M2 5V3a1 1 0 0 1 1-1h2M11 2h2a1 1 0 0 1 1 1v2M14 11v2a1 1 0 0 1-1 1h-2M5 14H3a1 1 0 0 1-1-1v-2M2 8h12" /></I>;
export const IconAds = (p: P) => <I {...p}><path d="M2.25 6.25v3.5h2.5L9.5 12.5v-9L4.75 6.25Z" /><path d="M12 5.5a3.5 3.5 0 0 1 0 5" /></I>;
export const IconCost = (p: P) => <I {...p}><circle cx="8" cy="8" r="6" /><path d="M9.9 5.9c-.4-.6-1.1-.9-1.9-.9-1.1 0-2 .6-2 1.5S6.9 7.9 8 8.1s2 .6 2 1.5-.9 1.5-2 1.5c-.8 0-1.5-.3-1.9-.9M8 4v1M8 11v1" /></I>;
export const IconAudit = (p: P) => <I {...p}><path d="M8 1.75 2.75 3.75v4c0 3.1 2.2 5.4 5.25 6.5 3.05-1.1 5.25-3.4 5.25-6.5v-4Z" /><path d="m5.75 8 1.6 1.6 2.9-3.1" /></I>;
export const IconChevron = (p: P) => <I {...p}><path d="m6 4 4 4-4 4" /></I>;
export const IconChevronDown = (p: P) => <I {...p}><path d="m4 6 4 4 4-4" /></I>;
export const IconExternal = (p: P) => <I {...p}><path d="M9.5 2.5h4v4M13.5 2.5 8 8M11.5 9v3.5a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1H7" /></I>;
export const IconCheck = (p: P) => <I {...p}><path d="m3.5 8.5 3 3 6-7" /></I>;
export const IconDownload = (p: P) => <I {...p}><path d="M8 2.5v8M4.75 7.5 8 10.75 11.25 7.5M2.75 13.5h10.5" /></I>;
export const IconMessage = (p: P) => <I {...p}><path d="M2.5 3.5h11v7.5H7l-3 2.5V11H2.5Z" /></I>;
export const IconMenu = (p: P) => <I {...p}><path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11" /></I>;
export const IconLock = (p: P) => <I {...p}><rect x="3" y="7" width="10" height="7" rx="1.5" /><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" /></I>;
export const IconEye = (p: P) => <I {...p}><path d="M1.75 8S4 3.75 8 3.75 14.25 8 14.25 8 12 12.25 8 12.25 1.75 8 1.75 8Z" /><circle cx="8" cy="8" r="1.75" /></I>;
export const IconFilter = (p: P) => <I {...p}><path d="M2.25 3.25h11.5L9.25 8.5v4.25l-2.5 1V8.5Z" /></I>;
export const IconClock = (p: P) => <I {...p}><circle cx="8" cy="8" r="6" /><path d="M8 4.75V8l2.25 1.5" /></I>;
export const IconHealth = (p: P) => <I {...p}><path d="M1.75 8.5h3l1.5-4 3 8 1.5-4h3.5" /></I>;
