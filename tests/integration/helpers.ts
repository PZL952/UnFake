import { execFileSync } from "node:child_process";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Keys come from the environment, or from the running local stack (`supabase status`); none are committed.
function localStatus(): Record<string, string> {
  try {
    const out = execFileSync("pnpm", ["-s", "exec", "supabase", "status", "-o", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 20000 });
    return JSON.parse(out.slice(out.indexOf("{"))) as Record<string, string>;
  } catch {
    return {};
  }
}
const needLocal = !process.env.SUPABASE_SECRET_KEY || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const local = needLocal ? localStatus() : {};
export const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? local.API_URL ?? "http://127.0.0.1:54321";
export const SB_ANON = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? local.PUBLISHABLE_KEY ?? "";
export const SB_SECRET = process.env.SUPABASE_SECRET_KEY ?? local.SECRET_KEY ?? "";

export async function supabaseUp(): Promise<boolean> {
  if (!SB_ANON || !SB_SECRET) return false;
  try {
    const r = await fetch(`${SB_URL}/auth/v1/health`, { headers: { apikey: SB_ANON }, signal: AbortSignal.timeout(2000) });
    return r.ok;
  } catch {
    return false;
  }
}

export const admin = () => createClient(SB_URL, SB_SECRET, { auth: { persistSession: false } });

export async function userClient(email: string): Promise<{ client: SupabaseClient; id: string }> {
  const password = "fixture-password-123";
  const a = admin();
  const created = await a.auth.admin.createUser({ email, password, email_confirm: true });
  let id = created.data.user?.id;
  if (!id) {
    const list = await a.auth.admin.listUsers({ perPage: 1000 });
    id = list.data.users.find((u) => u.email === email)?.id;
  }
  if (!id) throw new Error(`could not create ${email}: ${created.error?.message}`);
  const client = createClient(SB_URL, SB_ANON, { auth: { persistSession: false } });
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return { client, id };
}
