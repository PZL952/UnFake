/**
 * How website-authenticity evidence (authenticity.ts) changes the investigation priority. Kept free of network
 * modules: score.ts is also bundled into pages that run in the browser.
 */
import type { AuthEvidence, EvidenceStrength } from "./siteIds";

const WEIGHT: Record<EvidenceStrength, number> = { strong: 15, medium: 8, weak: 3, info: 0, exculpatory: 0 };

/**
 * How authenticity evidence changes the investigation priority. Independent signals must agree: with only one
 * medium/strong kind of evidence the raise is capped at +10; with two or more at +30. Weak evidence alone adds little.
 */
export function authenticityScore(ev: AuthEvidence[] | undefined): { delta: number; signals: string[]; exculpatory?: AuthEvidence; claimsBrand: boolean; network: boolean } {
  const list = ev ?? [];
  const raising = list.filter((e) => WEIGHT[e.strength] > 0);
  const independent = new Set(raising.filter((e) => e.strength !== "weak").map((e) => e.kind)).size;
  const sum = raising.reduce((n, e) => n + WEIGHT[e.strength], 0);
  const delta = Math.min(sum, independent >= 2 ? 30 : 10);
  return {
    delta,
    signals: list.filter((e) => e.strength !== "exculpatory").slice(0, 8).map((e) => `authenticity (${e.strength}): ${e.summary}`),
    exculpatory: list.find((e) => e.strength === "exculpatory"),
    claimsBrand: list.some((e) => e.kind === "claims_brand_identity" || (e.kind === "copied_legal_text" && e.strength === "strong")),
    network: list.some((e) => e.kind === "shared_identifiers"),
  };
}

