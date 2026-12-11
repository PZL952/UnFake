/** Pure helpers for the downloadable discovery (prospect) report of a scan. */

export interface ScanStamp {
  id: string;
  org_id: string;
  finished_at: string | null;
  created_at: string;
}

/** Latest finished scan per organization. Expects scans already filtered to status "done". */
export function latestScanPerOrg<T extends ScanStamp>(scans: T[]): Map<string, T> {
  const out = new Map<string, T>();
  const at = (s: ScanStamp) => s.finished_at ?? s.created_at;
  for (const s of scans) {
    const cur = out.get(s.org_id);
    if (!cur || at(s) > at(cur)) out.set(s.org_id, s);
  }
  return out;
}

/** File name for the downloaded report, e.g. unfake-scan-alpine-hearing-protection-2026-12-11.html */
export function reportFileName(brandName: string, when: string | null): string {
  const slug =
    brandName
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "brand";
  const date = when && /^\d{4}-\d{2}-\d{2}/.test(when) ? when.slice(0, 10) : "";
  return `unfake-scan-${slug}${date ? `-${date}` : ""}.html`;
}
