/**
 * Suggests product words (category terms) for brand fixtures with the configured AI provider.
 *   pnpm terms fixtures/brands/dopper.json [more.json ...]
 * Prints the suggestion next to the words in the file; files are not changed.
 */
import { readFile } from "node:fs/promises";
import { Budget } from "../src/discovery/budget";
import { suggestCategoryTerms } from "../src/discovery/categoryTerms";
import { BrandProfileSchema } from "../src/discovery/types";

const files = process.argv.slice(2);
if (!files.length) {
  console.error("usage: pnpm terms <brand.json> [...]");
  process.exit(1);
}
const budget = new Budget({ maxPaidRequests: 0, maxAiCalls: files.length, maxEstimatedUsd: 0.05 * files.length, maxFreeRequests: 200 });
for (const f of files) {
  const brand = BrandProfileSchema.parse(JSON.parse(await readFile(f, "utf8")));
  const t0 = Date.now();
  try {
    const r = await suggestCategoryTerms(brand, budget);
    if (!r) {
      console.error("No AI provider configured (AI_PROVIDER, AI_MODEL, AI_API_KEY).");
      process.exit(1);
    }
    console.log(`\n## ${brand.name}  (${((Date.now() - t0) / 1000).toFixed(1)} s, read: ${r.pages.join(", ") || "nothing"})`);
    console.log(`AI:   ${r.terms.join(", ")}`);
    console.log(`file: ${brand.categoryTerms.join(", ") || "(none)"}`);
  } catch (e) {
    console.log(`\n## ${brand.name}: failed: ${(e as Error).message}`);
  }
}
console.log("\nUsage:", JSON.stringify(budget.report()));
