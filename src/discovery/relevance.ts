/**
 * Cheap, deterministic brand and product relevance (no network, no AI). Used before any expensive step and by the
 * scoring rules of every channel, so "is this about the brand?" is answered the same way everywhere.
 *
 * Product words make a result more relevant; they are never a mandatory filter for domains, social accounts or ads
 * ("Brand Official Outlet", "Brand 80% off" name no product and can still be threats). Only marketplace listings,
 * which always describe a product, use missing product words to set a result aside.
 */
import type { BrandProfile } from "./types";

/** Text without decorations: "L͎i͎t͎t͎l͎e͎", mathematical bold and full-width letters become plain lowercase "little". */
export const foldText = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The brand's names as word lists ("air up" -> ["air","up"]), with aliases. */
const nameWords = (brand: BrandProfile) =>
  [brand.name, ...brand.aliases]
    .map((n) => foldText(n).split(/[^\p{L}\p{N}]+/u).filter(Boolean))
    .filter((w) => w.length > 0);

const patterns = new WeakMap<BrandProfile, RegExp>();

/**
 * One pattern for all written forms of the brand name: "air up", "Air-Up", "AIRUP", "air_up", "air up®", "airup's".
 * Word-bounded, so "chair upholstery" does not name "air up" and "Loopy" does not name "Loop".
 */
export function brandPattern(brand: BrandProfile): RegExp {
  const cached = patterns.get(brand);
  if (cached) return cached;
  const forms = new Set<string>();
  for (const words of nameWords(brand)) {
    forms.add(words.map(escapeRe).join("[\\s\\-_.·]*"));
  }
  for (const t of brand.domainTokens) forms.add(escapeRe(foldText(t)));
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${[...forms].join("|")})(?![\\p{L}\\p{N}])`, "u");
  patterns.set(brand, re);
  return re;
}

/** Whether a text names the brand (any written form, decorations ignored). */
export const namesBrand = (text: string | undefined, brand: BrandProfile) => Boolean(text) && brandPattern(brand).test(foldText(text as string));

/**
 * Like namesBrand, but a brand name that ends in one of its own product words ("Loop Earplugs") also counts when the
 * text has the rest of the name plus a product word: marketplaces list "Loop Switch 2 oordopjes", not "Loop Earplugs".
 */
export function namesBrandOrCore(text: string | undefined, brand: BrandProfile): boolean {
  if (!text) return false;
  if (namesBrand(text, brand)) return true;
  const words = nameWords(brand)[0] ?? [];
  const terms = brand.categoryTerms.map((x) => foldText(x)).filter(Boolean);
  const core = words.filter((w) => !terms.some((t) => w.startsWith(t.replace(/\s+/g, "")) || t.startsWith(w)));
  if (!core.length || core.length === words.length) return false;
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${core.map(escapeRe).join("[\\s\\-_.·]*")}(?![\\p{L}\\p{N}])`, "u");
  const t = foldText(text);
  return re.test(t) && brand.categoryTerms.some((x) => t.includes(foldText(x)));
}

/**
 * Brand names made of short everyday words ("air up", "Loop", "Rains") also occur in unrelated text. For those, a
 * marketplace listing or social post needs product context before it counts as being about the brand.
 */
export function isAmbiguousName(brand: BrandProfile): boolean {
  const words = nameWords(brand)[0] ?? [];
  return words.length > 0 && words.every((w) => w.length <= 5);
}

/** The brand's product words found in a text, with the brand name itself removed first ("Fixture Toys" is not "toys"). */
export function productTerms(text: string, brand: BrandProfile): string[] {
  const t = foldText(text).replace(new RegExp(brandPattern(brand).source, "gu"), " ");
  // A term starts a word ("bottles", "drinkfles" for "fles" is a compound and still counts at its end); short terms
  // (3 letters) must be a whole word, optionally plural, so "jas" does not match "Jason" and "pod" not "podcast".
  const hit = (term: string) => {
    const e = escapeRe(term);
    const re = term.length <= 3 ? new RegExp(`(?<![\\p{L}\\p{N}])${e}(?:s|en|es|sen)?(?![\\p{L}\\p{N}])`, "u") : new RegExp(`${e}`, "u");
    return re.test(t);
  };
  return [...new Set(brand.categoryTerms.map((x) => foldText(x)).filter((x) => x && hit(x)))];
}

export type Relevance =
  /** Names the brand and one of its product words. */
  | "brand_product"
  /** Names the brand, no product word (fine for a domain or account name; weak for a listing). */
  | "brand_only"
  /** Product words but no brand name: a generic or competing product. */
  | "category_only"
  | "none";

export function relevanceOf(text: string, brand: BrandProfile): Relevance {
  const named = namesBrand(text, brand);
  const product = brand.categoryTerms.length === 0 || productTerms(text, brand).length > 0;
  if (named) return product ? "brand_product" : "brand_only";
  return productTerms(text, brand).length ? "category_only" : "none";
}

function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0] as number;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j] as number;
      row[j] = Math.min((row[j] as number) + 1, (row[j - 1] as number) + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[b.length] as number;
}

/**
 * A brand name that is one or two letters away from its own official domain ("MauntainsFlame" for mountainsflame.nl)
 * is probably a typo: every search and the Meta ad search use the name, so a typo silently costs findings. Returns
 * the domain label it differs from, or undefined when the name matches a domain (or is not close to any).
 */
export function brandNameTypo(brand: BrandProfile): string | undefined {
  const name = foldText(brand.name).replace(/[^a-z0-9]/g, "");
  if (name.length < 5) return undefined;
  const labels = brand.officialDomains.map((d) => foldText(d.replace(/^www\./, "").split(".")[0] ?? "").replace(/[^a-z0-9]/g, ""));
  if (labels.some((l) => l === name || l.includes(name) || name.includes(l))) return undefined;
  return labels.find((l) => l.length >= 5 && editDistance(name, l) <= 2);
}
