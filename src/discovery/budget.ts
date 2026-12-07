/**
 * Per-run budget meter. Every paid or rate-limited external call must go through `spend()`.
 * When a limit would be exceeded the call is refused (BudgetExceeded), never silently continued.
 */
export interface BudgetLimits {
  maxPaidRequests: number;
  maxAiCalls: number;
  maxEstimatedUsd: number;
  maxFreeRequests: number; // politeness cap for free public services (DNS, RDAP, page fetches)
}

export const PILOT_DEFAULTS: BudgetLimits = {
  maxPaidRequests: 40,
  maxAiCalls: 20,
  maxEstimatedUsd: 1.1, // ~ EUR 1
  maxFreeRequests: 5000,
};

export class BudgetExceeded extends Error {}

export type Kind = "paid" | "ai" | "free";

export interface UsageRow {
  provider: string;
  kind: Kind;
  requests: number;
  estUsd: number;
  errors: number;
}

export class Budget {
  private rows = new Map<string, UsageRow>();
  constructor(readonly limits: BudgetLimits = PILOT_DEFAULTS) {}

  private total(kind?: Kind) {
    let n = 0;
    let usd = 0;
    for (const r of this.rows.values()) {
      if (!kind || r.kind === kind) n += r.requests;
      usd += r.estUsd;
    }
    return { n, usd };
  }

  /** Reserve one call. Throws BudgetExceeded instead of exceeding any limit. */
  spend(provider: string, kind: Kind, estUsd = 0): void {
    const { n } = this.total(kind);
    const { usd } = this.total();
    const cap =
      kind === "paid" ? this.limits.maxPaidRequests : kind === "ai" ? this.limits.maxAiCalls : this.limits.maxFreeRequests;
    if (n + 1 > cap) throw new BudgetExceeded(`${kind} request limit ${cap} reached (${provider})`);
    if (usd + estUsd > this.limits.maxEstimatedUsd)
      throw new BudgetExceeded(`estimated spend limit $${this.limits.maxEstimatedUsd} reached (${provider})`);
    const row = this.rows.get(provider) ?? { provider, kind, requests: 0, estUsd: 0, errors: 0 };
    row.requests += 1;
    row.estUsd += estUsd;
    this.rows.set(provider, row);
  }

  error(provider: string): void {
    const row = this.rows.get(provider);
    if (row) row.errors += 1;
  }

  report(): UsageRow[] {
    return [...this.rows.values()].sort((a, b) => a.provider.localeCompare(b.provider));
  }
}
