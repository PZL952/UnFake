import type { Budget } from "../budget";
import { getJson, sleep } from "../net";

/** Wait before the one retry after an RDAP 429. */
const RDAP_RETRY_MS = 2000;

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
  vcardArray?: [string, [string, unknown, string, unknown][]];
  entities?: RdapEntity[];
}
interface RdapDomain {
  status?: string[];
  events?: { eventAction: string; eventDate: string }[];
  entities?: RdapEntity[];
}

export interface RdapResult {
  status: "ok" | "not_found" | "error" | "unsupported";
  registeredAt?: string;
  registrar?: string;
  /** The registrar's abuse mailbox (role address only), for complaint drafts. */
  registrarAbuseEmail?: string;
  /** Registry status codes, lowercase ("client hold", "server hold", "inactive", ...). */
  eppStatus?: string[];
}

function vcardField(e: RdapEntity, name: string): string | undefined {
  const f = e.vcardArray?.[1]?.find((x) => x[0] === name);
  return typeof f?.[3] === "string" ? f[3] : undefined;
}

function vcardName(e: RdapEntity): string | undefined {
  return vcardField(e, "fn");
}

/** Local parts that name a function, not a person. Anything else is not stored (no personal data). */
const ROLE_MAILBOX = /abuse|noc|security|cert|csirt|support|helpdesk|legal|compliance|hostmaster|registrar|domains?|info|contact|report|trust|safety/;

/**
 * The first abuse mailbox in an RDAP entity tree: an entity with the "abuse" role, not marked as an
 * individual, whose address is a role mailbox (abuse@, noc@, ...). Personal contacts are skipped.
 */
export function abuseEmail(entities: RdapEntity[] | undefined, depth = 0): string | undefined {
  if (!entities || depth > 3) return undefined;
  for (const e of entities) {
    if (e.roles?.includes("abuse") && vcardField(e, "kind") !== "individual") {
      const email = vcardField(e, "email")?.trim().toLowerCase().replace(/^mailto:/, "");
      const local = email?.match(/^([^@\s]+)@[a-z0-9.-]+\.[a-z]{2,}$/)?.[1];
      if (email && local && ROLE_MAILBOX.test(local)) return email;
    }
  }
  for (const e of entities) {
    const nested = abuseEmail(e.entities, depth + 1);
    if (nested) return nested;
  }
  return undefined;
}

/** Abuse web forms of large networks that prefer a form over e-mail (matched on the RDAP network name). */
const ABUSE_FORMS: [RegExp, string][] = [
  [/^CLOUDFLARE/i, "https://abuse.cloudflare.com/"],
  [/^(GOOGLE|GOOGLE-CLOUD)/i, "https://support.google.com/legal/troubleshooter/1114905"],
  [/^AMAZON/i, "https://support.aws.amazon.com/#/contacts/report-abuse"],
];

export function abuseFormFor(network: string | undefined): string | undefined {
  return network ? ABUSE_FORMS.find(([re]) => re.test(network))?.[1] : undefined;
}

/** Registration date + registrar via the registry's RDAP server. Personal data is not stored. */
export async function rdapDomain(domain: string, budget: Budget): Promise<RdapResult> {
  const tld = domain.split(".").pop() ?? "";
  const base = await rdapBase(tld, budget).catch(() => null);
  if (!base) return { status: "unsupported" };
  budget.spend(`rdap:${new URL(base).host}`, "free");
  try {
    const get = () => getJson<RdapDomain>(`${base}domain/${encodeURIComponent(domain)}`, { headers: { accept: "application/rdap+json" }, timeoutMs: 15000 });
    let { status, json } = await get();
    // Registries rate-limit RDAP (seen: .shop answered 429 within a scan). One polite retry before giving up.
    if (status === 429) {
      await sleep(RDAP_RETRY_MS);
      budget.spend(`rdap:${new URL(base).host}`, "free");
      ({ status, json } = await get());
    }
    if (status === 404) return { status: "not_found" };
    if (status !== 200 || !json) return { status: "error" };
    const reg = json.events?.find((e) => e.eventAction === "registration")?.eventDate;
    const registrarEntity = json.entities?.find((e) => e.roles?.includes("registrar"));
    return {
      status: "ok",
      registeredAt: reg,
      registrar: registrarEntity ? vcardName(registrarEntity) : undefined,
      registrarAbuseEmail: abuseEmail(registrarEntity?.entities) ?? abuseEmail(json.entities),
      eppStatus: Array.isArray(json.status) ? json.status.filter((x): x is string => typeof x === "string").map((x) => x.toLowerCase()).slice(0, 10) : undefined,
    };
  } catch {
    budget.error(`rdap:${new URL(base).host}`);
    return { status: "error" };
  }
}

export interface IpInfo {
  network?: string;
  country?: string;
  /** The network's abuse mailbox (role address only). */
  abuseEmail?: string;
  /** A known abuse web form for this network, when it prefers one. */
  abuseForm?: string;
}

/** Network name, country and abuse contact for an IP via RIR RDAP (rdap.org redirects to the right RIR). */
export async function rdapIp(ip: string, budget: Budget): Promise<IpInfo> {
  budget.spend("rdap-ip", "free");
  try {
    const { json } = await getJson<{ name?: string; country?: string; entities?: RdapEntity[] }>(`https://rdap.org/ip/${ip}`, {
      headers: { accept: "application/rdap+json" },
      timeoutMs: 15000,
    });
    return { network: json?.name, country: json?.country, abuseEmail: abuseEmail(json?.entities), abuseForm: abuseFormFor(json?.name) };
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

/**
 * The archive capture closest to now of a host's home page (Wayback availability API), for sites we cannot read
 * today. Undefined when the archive has none. Free, one request.
 */
export async function waybackLatest(host: string, budget: Budget): Promise<{ url: string; rawUrl: string; timestamp: string } | undefined> {
  budget.spend("archive.org", "free");
  try {
    const ts = new Date().toISOString().replace(/\D/g, "").slice(0, 14);
    const { json } = await getJson<{ archived_snapshots?: { closest?: { url: string; timestamp: string; available: boolean; status?: string } } }>(
      `https://archive.org/wayback/available?url=${encodeURIComponent(host)}&timestamp=${ts}`,
      { timeoutMs: 20000 },
    );
    const s = json?.archived_snapshots?.closest;
    if (!s?.available || (s.status && s.status !== "200")) return undefined;
    // "id_" asks for the page as archived, without the archive's own toolbar and link rewriting.
    const rawUrl = s.url.replace(/^http:/, "https:").replace(/\/web\/(\d{14})\//, "/web/$1id_/");
    return { url: s.url, rawUrl, timestamp: s.timestamp };
  } catch {
    budget.error("archive.org");
    return undefined;
  }
}
