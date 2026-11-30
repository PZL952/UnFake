import type { Budget } from "../budget.js";
import { getJson } from "../net.js";

let bootstrap: Map<string, string> | null = null;

async function rdapBase(tld: string, budget: Budget): Promise<string | null> {
  if (!bootstrap) {
    budget.spend("iana-bootstrap", "free");
    const { json } = await getJson<{ services: [string[], string[]][] }>("https://data.iana.org/rdap/dns.json");
    bootstrap = new Map();
    for (const [tlds, urls] of json?.services ?? []) {
      const url = urls.find((u) => u.startsWith("https")) ?? urls[0];
      if (url) for (const t of tlds) bootstrap.set(t.toLowerCase(), url.endsWith("/") ? url : `${url}/`);
    }
  }
  return bootstrap.get(tld.toLowerCase()) ?? null;
}

interface RdapEntity {
  roles?: string[];
  vcardArray?: [string, [string, unknown, string, string][]];
}
interface RdapDomain {
  events?: { eventAction: string; eventDate: string }[];
  entities?: RdapEntity[];
}

export interface RdapResult {
  status: "ok" | "not_found" | "error" | "unsupported";
  registeredAt?: string;
  registrar?: string;
}

function vcardName(e: RdapEntity): string | undefined {
  const fn = e.vcardArray?.[1]?.find((f) => f[0] === "fn");
  return typeof fn?.[3] === "string" ? fn[3] : undefined;
}

/** Registration date + registrar via the registry's RDAP server. Personal data is not stored. */
export async function rdapDomain(domain: string, budget: Budget): Promise<RdapResult> {
  const tld = domain.split(".").pop() ?? "";
  const base = await rdapBase(tld, budget).catch(() => null);
  if (!base) return { status: "unsupported" };
  budget.spend(`rdap:${new URL(base).host}`, "free");
  try {
    const { status, json } = await getJson<RdapDomain>(`${base}domain/${encodeURIComponent(domain)}`, {
      headers: { accept: "application/rdap+json" },
      timeoutMs: 15000,
    });
    if (status === 404) return { status: "not_found" };
    if (status !== 200 || !json) return { status: "error" };
    const reg = json.events?.find((e) => e.eventAction === "registration")?.eventDate;
    const registrarEntity = json.entities?.find((e) => e.roles?.includes("registrar"));
    return { status: "ok", registeredAt: reg, registrar: registrarEntity ? vcardName(registrarEntity) : undefined };
  } catch {
    budget.error(`rdap:${new URL(base).host}`);
    return { status: "error" };
  }
}

/** Network name + country for an IP via RIR RDAP (rdap.org redirects to the right RIR). */
export async function rdapIp(ip: string, budget: Budget): Promise<{ network?: string; country?: string }> {
  budget.spend("rdap-ip", "free");
  try {
    const { json } = await getJson<{ name?: string; country?: string }>(`https://rdap.org/ip/${ip}`, {
      headers: { accept: "application/rdap+json" },
      timeoutMs: 15000,
    });
    return { network: json?.name, country: json?.country };
  } catch {
    budget.error("rdap-ip");
    return {};
  }
}

/** Wayback Machine availability API: oldest-known snapshot gives historical context (free, no key). */
export async function waybackSnapshot(domain: string, budget: Budget): Promise<{ url: string; timestamp: string } | undefined> {
  budget.spend("archive.org", "free");
  try {
    const { json } = await getJson<{ archived_snapshots?: { closest?: { url: string; timestamp: string; available: boolean } } }>(
      `https://archive.org/wayback/available?url=${encodeURIComponent(domain)}&timestamp=19960101`,
      { timeoutMs: 20000 },
    );
    const s = json?.archived_snapshots?.closest;
    return s?.available ? { url: s.url, timestamp: s.timestamp } : undefined;
  } catch {
    budget.error("archive.org");
    return undefined;
  }
}
