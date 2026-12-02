import type { Budget } from "../budget";
import { getJson } from "../net";

interface DohAnswer {
  Status: number;
  Answer?: { type: number; data: string }[];
}

/** DNS over HTTPS (Google public resolver). Free; no key. */
export async function resolve(name: string, type: "A" | "AAAA" | "MX" | "NS" | "TXT", budget: Budget): Promise<string[] | null> {
  budget.spend("dns.google", "free");
  try {
    const { status, json } = await getJson<DohAnswer>(
      `https://dns.google/resolve?name=${encodeURIComponent(name)}&type=${type}`,
      { timeoutMs: 10000 },
    );
    if (status !== 200 || !json) {
      budget.error("dns.google");
      return null;
    }
    if (json.Status === 3) return []; // NXDOMAIN
    const code = { A: 1, AAAA: 28, MX: 15, NS: 2, TXT: 16 }[type];
    return (json.Answer ?? []).filter((a) => a.type === code).map((a) => a.data);
  } catch {
    budget.error("dns.google");
    return null;
  }
}

/** True if the name has NS delegation (i.e. it is registered), even when it has no A record. */
export async function isDelegated(domain: string, budget: Budget): Promise<boolean | null> {
  budget.spend("dns.google", "free");
  try {
    const { status, json } = await getJson<DohAnswer>(
      `https://dns.google/resolve?name=${encodeURIComponent(domain)}&type=NS`,
      { timeoutMs: 10000 },
    );
    if (status !== 200 || !json) return null;
    if (json.Status === 3) return false;
    return json.Status === 0;
  } catch {
    budget.error("dns.google");
    return null;
  }
}
