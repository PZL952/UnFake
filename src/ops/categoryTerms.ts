import type { SupabaseClient } from "@supabase/supabase-js";
import { Budget } from "../discovery/budget";
import { suggestCategoryTerms } from "../discovery/categoryTerms";
import type { Database } from "../lib/database.types";
import { type BrandRow, brandProfile } from "./mapping";

type Db = SupabaseClient<Database>;

/** A small budget of its own (one AI call, a few page fetches) when the words are made outside a scan. */
export const termsBudget = () => new Budget({ maxPaidRequests: 0, maxAiCalls: 1, maxEstimatedUsd: 0.02, maxFreeRequests: 40 });

/**
 * Asks the AI provider for the brand's product words and saves them on the brand.
 * Returns the saved words, or a short reason when nothing was saved. Never throws.
 * With `onlyIfEmpty`, words someone already entered are left alone (the scan and brand creation use this).
 */
export async function fillCategoryTerms(
  db: Db,
  brand: BrandRow,
  budget: Budget = termsBudget(),
  opts: { onlyIfEmpty?: boolean } = {},
): Promise<{ terms: string[] } | { reason: string }> {
  if (opts.onlyIfEmpty && brand.category_terms.length) return { reason: "brand already has product words" };
  try {
    const r = await suggestCategoryTerms(brandProfile(brand), budget);
    if (!r) return { reason: "no AI provider configured (AI_PROVIDER, AI_MODEL, AI_API_KEY)" };
    if (!r.terms.length) return { reason: "the AI gave no usable product words" };
    let q = db.from("brands").update({ category_terms: r.terms, updated_at: new Date().toISOString() }).eq("id", brand.id);
    // Never overwrite words an operator saved while the AI was answering.
    if (opts.onlyIfEmpty) q = q.filter("category_terms", "eq", "{}");
    const { data, error } = await q.select("id");
    if (error) return { reason: `saving failed: ${error.message}` };
    if (!data?.length) return { reason: "brand already has product words" };
    return { terms: r.terms };
  } catch (e) {
    return { reason: (e as Error).message.slice(0, 300) };
  }
}
