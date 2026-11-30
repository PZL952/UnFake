/** Create or promote an Unfake operator: `pnpm ops:add-staff someone@example.com [password]`. */
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/lib/database.types";

const [email, password] = process.argv.slice(2);
if (!email) throw new Error("usage: pnpm ops:add-staff <email> [password]");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY are required");
const db = createClient<Database>(url, key, { auth: { persistSession: false } });

let userId: string | undefined;
const created = await db.auth.admin.createUser({ email, password: password ?? crypto.randomUUID(), email_confirm: true });
userId = created.data.user?.id;
if (!userId) {
  const list = await db.auth.admin.listUsers({ perPage: 1000 });
  userId = list.data.users.find((u) => u.email === email)?.id;
}
if (!userId) throw new Error(created.error?.message ?? "user not found");
await db.from("staff").upsert({ user_id: userId, role: "admin" }).throwOnError();
console.log(`${email} is now an Unfake operator${password ? "" : " (random password: use 'forgot password' or pass one)"}`);
