/** Minimal RFC 4180 CSV parser (quotes, escaped quotes, CRLF, ; or , delimiter) for prospect imports. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, "");
  const firstLine = src.split(/\r?\n/, 1)[0] ?? "";
  const delim = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"' && field === "") quoted = true;
    else if (ch === delim) {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

export interface ProspectRow {
  name: string;
  website: string | null;
  contact_name: string | null;
  contact_email: string | null;
  country: string | null;
  notes: string | null;
}

const ALIASES: Record<keyof ProspectRow, string[]> = {
  name: ["name", "company", "brand", "bedrijf", "merk"],
  website: ["website", "url", "domain", "site", "domein"],
  contact_name: ["contact_name", "contact", "contactpersoon"],
  contact_email: ["contact_email", "email", "e-mail"],
  country: ["country", "land"],
  notes: ["notes", "note", "opmerkingen"],
};

/** Normalizes a website to a bare https origin (lowercase host, no path), or null if unusable. */
export function normalizeWebsite(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    if (!u.hostname.includes(".")) return null;
    return `https://${u.hostname.toLowerCase().replace(/^www\./, "")}`;
  } catch {
    return null;
  }
}

export interface ImportResult {
  rows: ProspectRow[];
  errors: { line: number; reason: string }[];
}

/** Maps CSV columns by header name; dedupes on website (first wins). Header row required. */
export function prospectsFromCsv(text: string, maxRows = 2000): ImportResult {
  const [header, ...body] = parseCsv(text);
  const errors: ImportResult["errors"] = [];
  if (!header) return { rows: [], errors: [{ line: 1, reason: "empty file" }] };
  const h = header.map((x) => x.trim().toLowerCase());
  const col = (k: keyof ProspectRow) => h.findIndex((x) => ALIASES[k].includes(x));
  const idx = Object.fromEntries((Object.keys(ALIASES) as (keyof ProspectRow)[]).map((k) => [k, col(k)])) as Record<keyof ProspectRow, number>;
  if (idx.name < 0) return { rows: [], errors: [{ line: 1, reason: "missing a 'name' column" }] };
  if (body.length > maxRows) errors.push({ line: maxRows + 2, reason: `only the first ${maxRows} rows are imported` });
  const seen = new Set<string>();
  const rows: ProspectRow[] = [];
  for (const [i, r] of body.slice(0, maxRows).entries()) {
    const get = (k: keyof ProspectRow) => (idx[k] >= 0 ? (r[idx[k]] ?? "").trim() : "");
    const line = i + 2;
    const name = get("name");
    if (!name) {
      errors.push({ line, reason: "missing name" });
      continue;
    }
    const rawSite = get("website");
    const website = rawSite ? normalizeWebsite(rawSite) : null;
    if (rawSite && !website) errors.push({ line, reason: `invalid website "${rawSite.slice(0, 60)}" (imported without website)` });
    const email = get("contact_email");
    const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email.toLowerCase() : null;
    if (email && !validEmail) errors.push({ line, reason: "invalid email (ignored)" });
    if (website) {
      if (seen.has(website)) {
        errors.push({ line, reason: `duplicate website ${website} in file` });
        continue;
      }
      seen.add(website);
    }
    rows.push({
      name: name.slice(0, 200),
      website,
      contact_name: get("contact_name").slice(0, 200) || null,
      contact_email: validEmail,
      country: get("country").slice(0, 2).toUpperCase() || null,
      notes: get("notes").slice(0, 2000) || null,
    });
  }
  return { rows, errors };
}
