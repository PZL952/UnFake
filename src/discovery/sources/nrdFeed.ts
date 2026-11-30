import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { inflateRawSync } from "node:zlib";
import { fetch } from "undici";
import type { Budget } from "../budget.js";
import { trustedDispatcher, UA } from "../net.js";

/**
 * WhoisDS free "newly registered domains" daily list (~70k names/day, a sample of all gTLD + some ccTLD
 * registrations). Shared across ALL brands: download once per day, match every brand locally.
 * Licence: free list; verify WhoisDS terms before commercial use (see PLAN.md).
 */
export async function fetchNrdDay(date: string, cacheDir: string, budget: Budget): Promise<string[] | null> {
  const file = join(cacheDir, `nrd-${date}.txt`);
  try {
    return (await readFile(file, "utf8")).split("\n").filter(Boolean);
  } catch {
    /* not cached */
  }
  budget.spend("whoisds-nrd", "free");
  const token = Buffer.from(`${date}.zip`).toString("base64");
  const res = await fetch(`https://www.whoisds.com//whois-database/newly-registered-domains/${token}/nrd`, {
    headers: { "user-agent": UA },
    dispatcher: trustedDispatcher,
    signal: AbortSignal.timeout(60000),
  });
  const buf = Buffer.from(await res.arrayBuffer());
  if (res.status !== 200 || buf.length < 100) return null;
  const names = unzipFirstEntry(buf).split(/\r?\n/).map((s) => s.trim().toLowerCase()).filter(Boolean);
  await mkdir(cacheDir, { recursive: true });
  await writeFile(file, names.join("\n"));
  return names;
}

/** Minimal single-entry ZIP reader (deflate or stored). */
function unzipFirstEntry(buf: Buffer): string {
  if (buf.readUInt32LE(0) !== 0x04034b50) throw new Error("not a zip");
  const method = buf.readUInt16LE(8);
  const nameLen = buf.readUInt16LE(26);
  const extraLen = buf.readUInt16LE(28);
  // sizes may be in data descriptor; use central directory for compressed size
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const cdOffset = buf.readUInt32LE(eocd + 16);
  const compSize = buf.readUInt32LE(cdOffset + 20);
  const start = 30 + nameLen + extraLen;
  const data = buf.subarray(start, start + compSize);
  return (method === 8 ? inflateRawSync(data) : data).toString("utf8");
}
