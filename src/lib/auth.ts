import "server-only";
import { redirect } from "next/navigation";
import { userDb } from "./supabase";

/** Require a signed-in Unfake operator. Returns the RLS-bound client (staff policies apply). */
export async function requireStaff() {
  const db = await userDb();
  const { data } = await db.auth.getUser();
  if (!data.user) redirect("/login");
  const { data: isStaff } = await db.rpc("is_staff");
  if (!isStaff) redirect("/login?error=not-staff");
  return { db, user: data.user };
}
