/**
 * Incremental Certificate Transparency monitor for static-ct-api ("tiled") logs. Provider-independent: reads public
 * logs directly. One call processes one log from its checkpoint forward, bounded by time, tiles and backlog, and
 * returns brand matches plus the new checkpoint. The caller stores matches first and the checkpoint second, so an
 * interruption repeats at most one batch (matches are deduplicated on insert) and never skips one.
 */
import { gunzipSync } from "node:zlib";
import { fetch } from "undici";
import { trustedDispatcher } from "../net";
import type { CtMatch, CtMatcher } from "./matcher";
import { dataTilePath, parseCheckpoint, parseDataTile, TILE_WIDTH } from "./tiles";

export interface CtLogConfig {
  id: string;
  name: string;
  /** Monitoring prefix of a static-ct-api log, ending in "/". */
  url: string;
}

export interface CtLogCursor {
  /** Next entry index to read (tile-aligned). null = never read: start at the log's current end (no history). */
  nextIndex: number | null;
}

export interface CtProcessOptions {
  /** Stop starting new tiles after this time (epoch ms). */
  deadlineAt: number;
  /** Max tiles per call (bandwidth cap per tick). */
  maxTiles: number;
  /** Parallel tile downloads. */
  concurrency: number;
  /**
   * Backlog bigger than this many entries (after an outage) is skipped, newest kept, and reported as a coverage gap,
   * so catching up never costs more than a bounded download.
   */
  maxBacklogEntries: number;
  userAgent?: string;
  /** Returns the (decompressed) body and the bytes received over the network. */
  fetchImpl?: (url: string) => Promise<CtFetched>;
}

export interface CtFetched {
  body: Uint8Array;
  wireBytes: number;
}

export interface CtLogMatch extends CtMatch {
  logId: string;
  entryIndex: number;
  entryAt: number;
}

export interface CtProcessResult {
  logId: string;
  treeSize: number;
  /** Checkpoint to store (only after the matches are stored). */
  nextIndex: number;
  tiles: number;
  entries: number;
  /** Bytes received over the network (compressed where the log compresses). */
  bytes: number;
  hostnames: number;
  matches: CtLogMatch[];
  /** Timestamp (ms) of the newest processed entry, for processing-latency monitoring. */
  lastEntryAt: number | null;
  /** Timestamp (ms) of the oldest processed entry (with lastEntryAt: the time span this call covered). */
  firstEntryAt: number | null;
  /** Entries skipped because the backlog was over the cap (coverage gap). */
  skipped: number;
  /** Entries between the checkpoint and the log's current size after this call. */
  backlog: number;
  cpuMs: number;
  error?: string;
}

export const CT_USER_AGENT = process.env.CT_USER_AGENT ?? "ct-brand-monitor/1.0";

async function defaultFetch(url: string, userAgent: string): Promise<CtFetched> {
  const res = await fetch(url, {
    headers: { "user-agent": userAgent, "accept-encoding": "gzip" },
    dispatcher: trustedDispatcher,
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`${res.status} ${url.replace(/^https?:\/\//, "").split("/")[0]}`);
  const buf = new Uint8Array(await res.arrayBuffer());
  const wire = Number(res.headers.get("content-length")) || buf.length;
  // Some logs serve gzip without Content-Encoding (static files): undici then leaves it compressed.
  const body = buf[0] === 0x1f && buf[1] === 0x8b ? new Uint8Array(gunzipSync(buf)) : buf;
  return { body, wireBytes: wire };
}

export async function processLog(log: CtLogConfig, cursor: CtLogCursor, matcher: CtMatcher, o: CtProcessOptions): Promise<CtProcessResult> {
  const get = o.fetchImpl ?? ((u: string) => defaultFetch(u, o.userAgent ?? CT_USER_AGENT));
  const cpu0 = process.cpuUsage();
  const base = log.url.endsWith("/") ? log.url : `${log.url}/`;
  const r: CtProcessResult = {
    logId: log.id, treeSize: 0, nextIndex: cursor.nextIndex ?? 0, tiles: 0, entries: 0, bytes: 0, hostnames: 0,
    matches: [], lastEntryAt: null, firstEntryAt: null, skipped: 0, backlog: 0, cpuMs: 0,
  };
  const done = () => {
    const c = process.cpuUsage(cpu0);
    r.cpuMs = Math.round((c.user + c.system) / 1000);
    r.backlog = Math.max(0, r.treeSize - r.nextIndex);
    return r;
  };
  try {
    const cp = await get(`${base}checkpoint`);
    r.bytes += cp.wireBytes;
    r.treeSize = parseCheckpoint(new TextDecoder().decode(cp.body)).treeSize;
  } catch (e) {
    r.error = `checkpoint: ${(e as Error).message}`;
    return done();
  }
  const fullTiles = Math.floor(r.treeSize / TILE_WIDTH);
  // First run: start at the current end of the log (no history download).
  let next = cursor.nextIndex ?? fullTiles * TILE_WIDTH;
  next -= next % TILE_WIDTH;
  if (r.treeSize - next > o.maxBacklogEntries) {
    const resume = Math.max(next, Math.floor((r.treeSize - o.maxBacklogEntries) / TILE_WIDTH) * TILE_WIDTH);
    r.skipped = resume - next;
    next = resume;
  }
  r.nextIndex = next;

  let tile = next / TILE_WIDTH;
  const lastTile = Math.min(fullTiles, tile + o.maxTiles); // exclusive
  while (tile < lastTile && Date.now() < o.deadlineAt) {
    const batch: number[] = [];
    for (let t = tile; t < lastTile && batch.length < o.concurrency; t++) batch.push(t);
    const got = await Promise.allSettled(batch.map((t) => get(`${base}${dataTilePath(t)}`)));
    let stop = false;
    for (let k = 0; k < batch.length; k++) {
      const g = got[k] as PromiseSettledResult<CtFetched>;
      const t = batch[k] as number;
      if (g.status === "rejected") {
        r.error = `tile ${t}: ${(g.reason as Error).message}`;
        stop = true;
        break;
      }
      let entries: ReturnType<typeof parseDataTile>;
      try {
        entries = parseDataTile(g.value.body);
      } catch (e) {
        r.error = `tile ${t}: ${(e as Error).message}`;
        stop = true;
        break;
      }
      r.bytes += g.value.wireBytes;
      r.tiles++;
      entries.forEach((e, i) => {
        r.entries++;
        r.hostnames += e.names.length;
        if (r.lastEntryAt === null || e.timestamp > r.lastEntryAt) r.lastEntryAt = e.timestamp;
        if (r.firstEntryAt === null || e.timestamp < r.firstEntryAt) r.firstEntryAt = e.timestamp;
        for (const name of e.names) {
          for (const m of matcher.match(name)) r.matches.push({ ...m, logId: log.id, entryIndex: t * TILE_WIDTH + i, entryAt: e.timestamp });
        }
      });
      r.nextIndex = (t + 1) * TILE_WIDTH;
    }
    if (stop) break;
    tile += batch.length;
  }
  return done();
}

/** Default starting selection (measured 2026-12-10, see docs/ADVANCED_DISCOVERY_PLAN.md §3.1): ~92% of the
 * registrable domains seen across 14 logs in the same 10-minute window. Expand only on measured incremental value. */
export const DEFAULT_CT_LOGS: CtLogConfig[] = [
  { id: "google-parcelyard-2027h1", name: "Google ParcelYard 2027h1", url: "https://storage.googleapis.com/parcelyard2027h1.prod.certificate.transparency.goog/" },
  { id: "sectigo-statue-2027h1", name: "Sectigo Statue 2027h1", url: "https://statue2027h1.mon.ct.sectigo.com/" },
  { id: "letsencrypt-sycamore-2027h1", name: "Let's Encrypt Sycamore 2027h1", url: "https://mon.sycamore.ct.letsencrypt.org/2027h1/" },
];

/** Other current static-ct-api logs, for coverage benchmarks and later expansion (not read by default). */
export const CT_CANDIDATE_LOGS: CtLogConfig[] = [
  { id: "google-plumbersarms-2027h1", name: "Google PlumbersArms 2027h1", url: "https://storage.googleapis.com/plumbersarms2027h1.prod.certificate.transparency.goog/" },
  { id: "letsencrypt-willow-2027h1", name: "Let's Encrypt Willow 2027h1", url: "https://mon.willow.ct.letsencrypt.org/2027h1/" },
  { id: "trustasia-luoshu-2027", name: "TrustAsia Luoshu 2027", url: "https://luoshu2027.trustasia.com/luoshu2027/" },
  { id: "ipng-halloumi-2027h1", name: "IPng Networks Halloumi 2027h1", url: "https://halloumi2027h1.mon.ct.ipng.ch/" },
  { id: "ipng-gouda-2027h1", name: "IPng Networks Gouda 2027h1", url: "https://gouda2027h1.mon.ct.ipng.ch/" },
  { id: "sectigo-monument-2027h1", name: "Sectigo Monument 2027h1", url: "https://monument2027h1.mon.ct.sectigo.com/" },
  { id: "microsec-eszigno-2027h1", name: "Microsec Eszigno 2027h1", url: "https://eszigno2027h1.mon.ct.e-szigno.hu/" },
  { id: "geomys-tuscolo-2027h1", name: "Geomys Tuscolo 2027h1", url: "https://tuscolo2027h1.skylight.geomys.org/" },
  { id: "geomys-trastevere-2027h1", name: "Geomys Trastevere 2027h1", url: "https://trastevere2027h1.skylight.geomys.org/" },
];
