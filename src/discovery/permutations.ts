/**
 * Deterministic lookalike-domain generation (dnstwist-style), tuned for EU e-commerce fraud:
 * brand + commerce/discount words, country words, common fake-shop TLDs, and typos.
 */

export const CORE_TLDS = ["com", "nl", "be", "eu", "de", "shop", "store", "online"];
export const EXTRA_TLDS = ["net", "org", "fr", "co", "info", "site", "top", "xyz", "sale", "shopping", "website", "live", "co.uk", "at", "ch", "es", "it", "pl"];

export const AFFIX_WORDS = [
  "outlet", "sale", "sales", "shop", "store", "official", "officialstore", "webshop", "online", "deals",
  "discount", "korting", "uitverkoop", "aanbieding", "kopen", "eshop", "nl", "be", "eu", "benelux", "nederland",
  "belgie", "europe", "de", "fr", "uk", "store-nl", "factory", "warehouse", "clearance", "kids", "baby", "toys",
];
const PREFIX_WORDS = ["shop", "buy", "the", "my", "official", "get", "outlet"];

/**
 * Country and market names that fake shops append to a brand ("brand-belgium.com", "brandschweiz.com",
 * "brandnederland.top"), in the languages of the markets we cover and the English names used by international
 * shop networks. Only on the TLDs those networks use most.
 */
export const COUNTRY_WORDS = [
  "netherlands", "holland", "nederland-nl", "belgium", "belgique", "belgien", "vlaanderen", "deutschland", "germany",
  "osterreich", "oesterreich", "austria", "schweiz", "suisse", "swiss", "france", "luxembourg", "espana", "spain", "italia",
  "italy", "portugal", "polska", "sverige", "danmark", "denmark", "norge", "suomi", "finland", "ireland", "uk", "usa",
];
const COUNTRY_TLDS = ["com", "shop", "store", "online", "top"];
/**
 * Country word on that country's own ccTLD ("brandosterreich.at", measured 2026-12-07: air-uposterreich.at) and
 * second-level names sold like a TLD (airup.com.de: one IP hosted a multi-brand .com.de network).
 */
const COUNTRY_CCTLD: Record<string, string> = {
  netherlands: "nl", holland: "nl", nederland: "nl", belgium: "be", belgique: "be", belgien: "be", vlaanderen: "be",
  deutschland: "de", germany: "de", osterreich: "at", oesterreich: "at", austria: "at", schweiz: "ch", suisse: "ch",
  swiss: "ch", france: "fr", luxembourg: "lu", espana: "es", spain: "es", italia: "it", italy: "it", portugal: "pt",
  polska: "pl", sverige: "se", danmark: "dk", denmark: "dk", norge: "no", suomi: "fi", finland: "fi", ireland: "ie", uk: "co.uk",
};
// de.com, eu.com and co.com answer NS for every name (wildcard, measured 2026-12-10): never a useful signal.
const SECOND_LEVEL_TLDS = ["com.de", "uk.com", "us.com"];

/** Product words usable inside a domain name ("bottle" in "brandbottleuk.com"): ASCII, one word, 3 to 12 letters. */
export const domainProductWords = (terms: string[]) =>
  [...new Set(terms.map((t) => t.toLowerCase()).filter((t) => /^[a-z]{3,12}$/.test(t)))].slice(0, 4);

const HOMOGLYPHS: Record<string, string[]> = {
  a: ["4"], e: ["3"], i: ["1", "l"], l: ["1", "i"], o: ["0"], s: ["5"], t: ["7"], c: ["k"], k: ["c"],
  u: ["v"], v: ["u"], m: ["rn", "nn"], w: ["vv"], g: ["q"],
};
const KEYBOARD: Record<string, string> = {
  q: "wa", w: "qes", e: "wrd", r: "etf", t: "ryg", y: "tuh", u: "yij", i: "uok", o: "ipl", p: "ol",
  a: "qsz", s: "adw", d: "sfe", f: "dgr", g: "fht", h: "gjy", j: "hku", k: "jli", l: "ko",
  z: "asx", x: "zcs", c: "xvd", v: "cbf", b: "vng", n: "bmh", m: "nj",
};

export function typoVariants(token: string): Set<string> {
  const out = new Set<string>();
  const t = token.replace(/-/g, "");
  for (let i = 0; i < t.length; i++) {
    out.add(t.slice(0, i) + t.slice(i + 1)); // omission
    out.add(t.slice(0, i + 1) + t[i] + t.slice(i + 1)); // repetition
    if (i < t.length - 1) out.add(t.slice(0, i) + t[i + 1] + t[i] + t.slice(i + 2)); // transposition
    const ch = t[i] as string;
    for (const r of HOMOGLYPHS[ch] ?? []) out.add(t.slice(0, i) + r + t.slice(i + 1));
    for (const r of KEYBOARD[ch] ?? "") out.add(t.slice(0, i) + r + t.slice(i + 1));
    if (i > 0) out.add(`${t.slice(0, i)}-${t.slice(i)}`); // hyphenation
  }
  out.delete(t);
  for (const v of [...out]) if (v.length < 4 || v.startsWith("-") || v.endsWith("-")) out.delete(v);
  return out;
}

export interface Permutation {
  domain: string;
  kind: "exact_tld" | "affix" | "typo";
}

export function generatePermutations(tokens: string[], opts: { typos?: boolean; productWords?: string[] } = {}): Permutation[] {
  const seen = new Map<string, Permutation["kind"]>();
  const add = (label: string, tlds: string[], kind: Permutation["kind"]) => {
    if (!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(label) || label.includes("--")) return;
    for (const tld of tlds) {
      const d = `${label}.${tld}`;
      if (!seen.has(d)) seen.set(d, kind);
    }
  };
  for (const raw of tokens) {
    const token = raw.toLowerCase();
    add(token, [...CORE_TLDS, ...EXTRA_TLDS, ...SECOND_LEVEL_TLDS], "exact_tld");
    for (const w of AFFIX_WORDS) {
      add(`${token}${w}`, [...CORE_TLDS, "top", "site"], "affix");
      add(`${token}-${w}`, [...CORE_TLDS, "top", "site"], "affix");
    }
    for (const w of COUNTRY_WORDS) {
      add(`${token}${w}`, COUNTRY_TLDS, "affix");
      add(`${token}-${w}`, COUNTRY_TLDS, "affix");
    }
    for (const [w, cc] of Object.entries(COUNTRY_CCTLD)) {
      add(`${token}${w}`, [cc], "affix");
      add(`${token}-${w}`, [cc], "affix");
    }
    // Brand + product word, alone or with a market ("brandbottle.com", "brandbottleuk.com", "brand-bottle-belgium.com").
    for (const p of opts.productWords ?? []) {
      add(`${token}${p}`, ["com", "shop", "store", "online"], "affix");
      add(`${token}-${p}`, ["com", "shop"], "affix");
      for (const w of ["nl", "be", "de", "uk", "eu", "shop", "store", "outlet", "sale", ...COUNTRY_WORDS.slice(0, 10)]) add(`${token}${p}${w}`, ["com"], "affix");
    }
    for (const w of PREFIX_WORDS) {
      add(`${w}${token}`, CORE_TLDS, "affix");
      add(`${w}-${token}`, CORE_TLDS, "affix");
    }
    if (opts.typos !== false && !token.includes("-")) {
      for (const v of typoVariants(token)) add(v, ["com", "nl", "be", "eu", "shop", "store"], "typo");
    }
  }
  return [...seen.entries()].map(([domain, kind]) => ({ domain, kind }));
}

/** Does a hostname contain one of the brand tokens (or a close typo of one)? Used for feed matching. */
export function matchesBrandToken(host: string, tokens: string[]): string | null {
  const h = host.toLowerCase();
  const flat = h.replace(/-/g, "");
  for (const t of tokens) {
    const tt = t.toLowerCase().replace(/-/g, "");
    if (flat.includes(tt)) return t;
  }
  return null;
}
