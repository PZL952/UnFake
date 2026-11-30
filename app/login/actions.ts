"use server";
import { redirect } from "next/navigation";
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
