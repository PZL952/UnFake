/**
 * Central brand matcher for Certificate Transparency hostnames: one automaton for all monitored brands, so the cost
 * per hostname does not grow with the number of customers (Aho-Corasick over brand tokens and their typo variants).
 *
 * A hostname matches when a brand token (or, for tokens of 6+ characters, a typo variant) appears in the name part of
 * its registrable domain and either starts it or follows a hyphen, a digit or a common shop prefix ("my", "shop", …).
 * That keeps "loopearplugs-za.com" and "nz-loopearplug.com" but drops "chairupholstery.ae" for the token "airup".
 */
import { domainToUnicode } from "node:url";
import { isWithinDomains, registrableDomain } from "../normalize";
import { AFFIX_WORDS, COUNTRY_WORDS, typoVariants } from "../permutations";

export interface CtBrand {
  id: string;
  orgId?: string;
  tokens: string[];
  /** Own and authorized domains: never matched. */
  excludeDomains: string[];
  /** Product words of the brand ("bottle", "earplugs"): accepted after a short token or a typo. */
  words?: string[];
}

export interface CtMatch {
  brandId: string;
  orgId?: string;
  hostname: string;
  registrableDomain: string;
  token: string;
  kind: "token" | "typo";
}

/** Words a fake shop puts before the brand ("myairup", "shop-loop…", "theairup"). */
const PREFIX_OK = new Set(["my", "the", "get", "buy", "shop", "official", "outlet", "best", "new", "real", "store", "sale", "go", "e", "i"]);
/** Hosting platforms whose customer sites are subdomains: the first label is matched as well. */
const HOSTED_SUFFIXES = ["myshopify.com", "pages.dev", "vercel.app", "netlify.app", "wixsite.com", "webflow.io", "github.io", "square.site", "web.app", "firebaseapp.com"];
/** Minimum token length for typo variants (shorter tokens give too many random hits). */
const TYPO_MIN = 6;
/** Tokens shorter than this ("airup", "rains") are everyday letter sequences: what follows them must look like a
 * fake-shop name (nothing, a hyphen/digit, a shop or country word, or a product word of the brand). Typos always. */
const SHORT_TOKEN = 7;
const SUFFIX_WORDS = [
  ...AFFIX_WORDS, ...COUNTRY_WORDS,
  "eesti", "latvija", "lietuva", "magyar", "cesko", "slovensko", "romania", "hrvatska", "ellada", "bulgaria", "slovenija",
  "australia", "canada", "mexico", "chile", "brasil", "india", "japan", "korea", "singapore", "malaysia", "philippines",
  "nz", "au", "ca", "at", "ch", "dk", "es", "fi", "gr", "hu", "ie", "it", "lu", "no", "pl", "pt", "ro", "se", "sk", "si", "cz", "za", "us", "in",
  "bottle", "bottles", "official", "offical", "shoponline", "store", "stores", "sale", "sales", "outlet", "online", "shop",
].map((w) => w.replace(/[^a-z0-9]/g, ""));

// Latin look-alikes used in IDN homograph domains (Cyrillic and Greek), mapped to ASCII.
const CONFUSABLE: Record<string, string> = {
  а: "a", е: "e", о: "o", р: "p", с: "c", х: "x", у: "y", і: "i", ј: "j", ѕ: "s", ԁ: "d", һ: "h", ӏ: "l", ԛ: "q", ԝ: "w",
  α: "a", ο: "o", ρ: "p", ν: "v", κ: "k", ι: "i", τ: "t", υ: "u",
};

const flatten = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** ASCII form of a label: punycode decoded, accents stripped, Cyrillic/Greek look-alikes mapped. */
export function asciiLabel(label: string): string {
  let s = label.toLowerCase();
  if (s.includes("xn--")) s = domainToUnicode(`${s}.invalid`).replace(/\.invalid$/, "") || s;
  s = s.normalize("NFKD").replace(/[̀-ͯ]/g, "");
  return [...s].map((c) => CONFUSABLE[c] ?? c).join("");
}

interface Pattern {
  brand: number;
  token: string;
  kind: "token" | "typo";
  length: number;
}

export class CtMatcher {
  private readonly brands: CtBrand[];
  private readonly goto: Map<string, number>[] = [new Map()];
  private readonly fail: number[] = [0];
  private readonly out: Pattern[][] = [[]];
  readonly patternCount: number;

  constructor(brands: CtBrand[]) {
    this.brands = brands;
    let count = 0;
    brands.forEach((b, bi) => {
      // Real tokens first, so a token that is also a typo of a longer token ("loopearplug") stays a token.
      const tokens = [...new Set(b.tokens.map(flatten))].filter((t) => t.length >= 4);
      const seen = new Set<string>(tokens);
      for (const t of tokens) {
        this.add({ brand: bi, token: t, kind: "token", length: t.length });
        count++;
      }
      for (const t of tokens) {
        if (t.length < TYPO_MIN) continue;
        for (const v of typoVariants(t)) {
          const fv = flatten(v);
          if (fv === t || fv.length < TYPO_MIN - 1 || seen.has(fv)) continue;
          seen.add(fv);
          this.add({ brand: bi, token: fv, kind: "typo", length: fv.length });
          count++;
        }
      }
    });
    this.patternCount = count;
    this.build();
  }

  private add(p: Pattern) {
    let s = 0;
    for (const c of p.token) {
      const g = this.goto[s] as Map<string, number>;
      let n = g.get(c);
      if (n === undefined) {
        n = this.goto.length;
        this.goto.push(new Map());
        this.fail.push(0);
        this.out.push([]);
        g.set(c, n);
      }
      s = n;
    }
    (this.out[s] as Pattern[]).push(p);
  }

  private build() {
    const queue: number[] = [];
    for (const n of (this.goto[0] as Map<string, number>).values()) queue.push(n);
    while (queue.length) {
      const r = queue.shift() as number;
      for (const [c, s] of this.goto[r] as Map<string, number>) {
        queue.push(s);
        let f = this.fail[r] as number;
        while (f && !(this.goto[f] as Map<string, number>).has(c)) f = this.fail[f] as number;
        const nf = (this.goto[f] as Map<string, number>).get(c);
        this.fail[s] = nf !== undefined && nf !== s ? nf : 0;
        (this.out[s] as Pattern[]).push(...(this.out[this.fail[s] as number] as Pattern[]));
      }
    }
  }

  /** All (pattern, end index) occurrences in `text`. */
  private scan(text: string): { p: Pattern; end: number }[] {
    const hits: { p: Pattern; end: number }[] = [];
    let s = 0;
    for (let i = 0; i < text.length; i++) {
      const c = text[i] as string;
      while (s && !(this.goto[s] as Map<string, number>).has(c)) s = this.fail[s] as number;
      s = (this.goto[s] as Map<string, number>).get(c) ?? 0;
      for (const p of this.out[s] as Pattern[]) hits.push({ p, end: i });
    }
    return hits;
  }

  /** Cheap pre-check: does any pattern occur anywhere in the text? */
  private hasAny(text: string): boolean {
    let s = 0;
    for (let i = 0; i < text.length; i++) {
      const c = text[i] as string;
      while (s && !(this.goto[s] as Map<string, number>).has(c)) s = this.fail[s] as number;
      s = (this.goto[s] as Map<string, number>).get(c) ?? 0;
      if ((this.out[s] as Pattern[]).length) return true;
    }
    return false;
  }

  /** Brand matches for one certificate hostname (empty for most hostnames). */
  match(hostname: string): CtMatch[] {
    const host = hostname.toLowerCase().replace(/^\*\./, "").replace(/\.$/, "");
    // Fast path: almost every hostname contains no pattern at all (no parsing needed).
    if (!host.includes("xn--") && !this.hasAny(flatten(host))) return [];
    if (!host.includes(".") || /^[\d.]+$/.test(host) || host.includes(":")) return [];
    const reg = registrableDomain(host);
    if (!reg) return [];
    const parts: string[] = [];
    // The registrable domain is one label plus its suffix (also for brand.com.de, see normalize.ts).
    const name = reg.split(".")[0];
    if (name) parts.push(name);
    if (HOSTED_SUFFIXES.some((s) => reg === s)) {
      const first = host.slice(0, host.length - reg.length - 1).split(".").pop();
      if (first) parts.push(first);
    }
    const found = new Map<string, CtMatch>();
    for (const part of parts) {
      const label = asciiLabel(part);
      // Flat text plus, per flat position, whether the original label had a boundary (hyphen/digit/start) before it.
      let flat = "";
      const boundary: boolean[] = [];
      let prevBoundary = true;
      for (const ch of label) {
        if (/[a-z0-9]/.test(ch)) {
          flat += ch;
          boundary.push(prevBoundary || /\d/.test(flat[flat.length - 2] ?? ""));
          prevBoundary = false;
        } else prevBoundary = true;
      }
      for (const { p, end } of this.scan(flat)) {
        const start = end - p.length + 1;
        const prefix = flat.slice(0, start);
        if (!(start === 0 || boundary[start] || PREFIX_OK.has(prefix))) continue;
        const b = this.brands[p.brand] as CtBrand;
        if (p.kind === "typo" || p.length < SHORT_TOKEN) {
          const suffix = flat.slice(end + 1);
          const words = b.words ?? [];
          const okSuffix = suffix === "" || boundary[end + 1] === true || [...SUFFIX_WORDS, ...words].some((w) => w && suffix.startsWith(w));
          if (!okSuffix) continue;
        }
        if (isWithinDomains(reg, b.excludeDomains)) continue;
        const key = `${b.id}|${reg}`;
        const prev = found.get(key);
        // A real token beats a typo variant for the same brand and domain.
        if (!prev || (prev.kind === "typo" && p.kind === "token")) {
          found.set(key, { brandId: b.id, orgId: b.orgId, hostname: host, registrableDomain: reg, token: p.token, kind: p.kind });
        }
      }
    }
    return [...found.values()];
  }
}
