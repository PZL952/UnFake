import type { SupabaseClient } from "@supabase/supabase-js";
import littleDutch from "../../fixtures/brands/little-dutch.json";
import loop from "../../fixtures/brands/loop-earplugs.json";
import secrid from "../../fixtures/brands/secrid.json";
import { type BrandProfile, BrandProfileSchema } from "../discovery/types";
import type { Database } from "../lib/database.types";
import { brandProfile } from "./mapping";

/** Research brands (not customers) for read-only live tests in ops; nothing is stored for them. */
const RESEARCH = [loop, littleDutch, secrid].map((b) => BrandProfileSchema.parse(b));

/** Brands to run a live source test for: all brands in the database plus the research brands. */
export async function testBrandChoices(db: SupabaseClient<Database>): Promise<{ key: string; profile: BrandProfile; research: boolean }[]> {
  const { data: rows } = await db.from("brands").select("*").order("name").limit(200);
  return [
    ...(rows ?? []).map((r) => ({ key: r.id, profile: brandProfile(r), research: false })),
    ...RESEARCH.map((p) => ({ key: `research:${p.id}`, profile: p, research: true })),
  ];
}
