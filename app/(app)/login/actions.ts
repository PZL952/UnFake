"use server";
import { redirect } from "next/navigation";
import { siteOrigin } from "@/lib/origin";
import { userDb } from "@/lib/supabase";

export async function signIn(form: FormData) {
  const db = await userDb();
  const { error } = await db.auth.signInWithPassword({ email: String(form.get("email") ?? ""), password: String(form.get("password") ?? "") });
  if (error) redirect("/login?error=invalid");
  const { data: staff } = await db.rpc("is_staff");
  redirect(staff ? "/ops" : "/portal");
}

export async function signOut() {
  const db = await userDb();
  await db.auth.signOut();
  redirect("/login");
}

/** Always shows the same confirmation, so the form does not reveal which emails have an account. */
export async function requestPasswordReset(form: FormData) {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    const db = await userDb();
    await db.auth.resetPasswordForEmail(email, { redirectTo: `${await siteOrigin()}/auth/callback?next=/account/password` });
  }
  redirect("/login/reset?sent=1");
}
