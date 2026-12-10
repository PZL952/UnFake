/**
 * Static CT API (C2SP static-ct-api, "tiled" logs) reading: checkpoint, data-tile paths and entry parsing.
 * Pure functions, no network. Spec: https://github.com/C2SP/C2SP/blob/main/static-ct-api.md
 *
 * A data tile holds 256 TileLeaf entries:
 *   uint64 timestamp; uint16 entry_type (0 = x509, 1 = precert);
 *   x509:    opaque cert<1..2^24-1>
 *   precert: opaque issuer_key_hash[32]; opaque tbs<1..2^24-1>
 *   opaque extensions<0..2^16-1>
 *   precert: opaque pre_certificate<1..2^24-1>
 *   opaque fingerprints<0..2^16-1>
 */

export const TILE_WIDTH = 256;

export interface Checkpoint {
  origin: string;
  treeSize: number;
}

/** First two lines of a checkpoint note: origin, tree size. */
export function parseCheckpoint(text: string): Checkpoint {
  const [origin, size] = text.split("\n");
  const treeSize = Number(size);
  if (!origin || !Number.isSafeInteger(treeSize) || treeSize < 0) throw new Error("invalid checkpoint");
  return { origin, treeSize };
}

/** Tile index path: 1234067 -> "x001/x234/067" (groups of three digits, all but the last prefixed with x). */
export function tileIndexPath(n: number): string {
  if (!Number.isSafeInteger(n) || n < 0) throw new Error("invalid tile index");
  const groups: string[] = [];
  let rest = n;
  do {
    groups.unshift(String(rest % 1000).padStart(3, "0"));
    rest = Math.floor(rest / 1000);
  } while (rest > 0);
  return groups.map((g, i) => (i < groups.length - 1 ? `x${g}` : g)).join("/");
}

/** URL path of data tile `n`; `width` < 256 asks for a partial tile (the log's newest, not yet full). */
export function dataTilePath(n: number, width = TILE_WIDTH): string {
  return `tile/data/${tileIndexPath(n)}${width < TILE_WIDTH ? `.p/${width}` : ""}`;
}

export interface TileEntry {
  /** Milliseconds since epoch at which the log accepted the entry. */
  timestamp: number;
  precert: boolean;
  /** DNS names from the certificate's subjectAltName (lowercase, as logged). */
  names: string[];
}

/** Parse a (decompressed) data tile. Throws on a malformed tile so a bad response never moves the checkpoint. */
export function parseDataTile(buf: Uint8Array): TileEntry[] {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const out: TileEntry[] = [];
  let p = 0;
  const need = (n: number) => {
    if (p + n > buf.length) throw new Error("truncated tile");
  };
  const u24 = () => {
    need(3);
    const v = ((buf[p] as number) << 16) | ((buf[p + 1] as number) << 8) | (buf[p + 2] as number);
    p += 3;
    return v;
  };
  const u16 = () => {
    need(2);
    const v = view.getUint16(p);
    p += 2;
    return v;
  };
  while (p < buf.length) {
    need(10);
    const timestamp = Number(view.getBigUint64(p));
    const type = view.getUint16(p + 8);
    p += 10;
    if (type !== 0 && type !== 1) throw new Error(`unknown entry type ${type}`);
    if (type === 1) {
      need(32);
      p += 32;
    }
    const len = u24();
    need(len);
    const body = buf.subarray(p, p + len);
    p += len;
    const extLen = u16(); // extensions
    p += extLen;
    if (type === 1) {
      const preLen = u24(); // pre_certificate
      p += preLen;
    }
    const fpLen = u16(); // fingerprints
    p += fpLen;
    if (p > buf.length) throw new Error("truncated tile");
    out.push({ timestamp, precert: type === 1, names: sanDnsNames(body) });
  }
  return out;
}

// OID 2.5.29.17 (subjectAltName) as DER: 06 03 55 1D 11
const SAN_OID = [0x06, 0x03, 0x55, 0x1d, 0x11];

/** DER length at `p` (after the tag byte). Returns [length, headerBytes] or null when invalid. */
function derLength(b: Uint8Array, p: number): [number, number] | null {
  const first = b[p];
  if (first === undefined) return null;
  if (first < 0x80) return [first, 1];
  const n = first & 0x7f;
  if (n === 0 || n > 3) return null;
  let len = 0;
  for (let i = 1; i <= n; i++) {
    const v = b[p + i];
    if (v === undefined) return null;
    len = len * 256 + v;
  }
  return [len, n + 1];
}

/**
 * dNSName entries of the subjectAltName extension in a DER certificate or TBSCertificate. Only the extension's own
 * bytes are read (Extension ::= SEQUENCE { extnID, critical?, extnValue OCTET STRING { GeneralNames } }), so names
 * elsewhere in the certificate are never picked up.
 */
export function sanDnsNames(der: Uint8Array): string[] {
  const names: string[] = [];
  outer: for (let i = 0; i + SAN_OID.length < der.length; i++) {
    for (let k = 0; k < SAN_OID.length; k++) if (der[i + k] !== SAN_OID[k]) continue outer;
    let p = i + SAN_OID.length;
    if (der[p] === 0x01) p += 3; // critical BOOLEAN
    if (der[p] !== 0x04) continue;
    const oct = derLength(der, p + 1);
    if (!oct) continue;
    p += 1 + oct[1];
    if (der[p] !== 0x30) continue;
    const seq = derLength(der, p + 1);
    if (!seq) continue;
    p += 1 + seq[1];
    const end = Math.min(der.length, p + seq[0]);
    while (p < end) {
      const tag = der[p];
      const l = derLength(der, p + 1);
      if (tag === undefined || !l) break;
      const start = p + 1 + l[1];
      if (tag === 0x82 && start + l[0] <= end) {
        let s = "";
        for (let j = start; j < start + l[0]; j++) s += String.fromCharCode(der[j] as number);
        if (/^[\x21-\x7e]+$/.test(s)) names.push(s.toLowerCase());
      }
      p = start + l[0];
    }
    break;
  }
  return names;
}
