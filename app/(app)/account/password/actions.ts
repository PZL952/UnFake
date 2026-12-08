"use server";
import { redirect } from "next/navigation";
import { userDb } from "@/lib/supabase";

export async function setPassword(form: FormData) {
  const password = String(form.get("password") ?? "");
  const again = String(form.get("again") ?? "");
  const fail = (msg: string): never => redirect(`/account/password?error=${encodeURIComponent(msg)}`);
  if (password.length < 10) fail("Kies een wachtwoord van minstens 10 tekens.");
  if (password !== again) fail("De twee wachtwoorden zijn niet gelijk.");
  const db = await userDb();
  const { data } = await db.auth.getUser();
  if (!data.user) redirect("/login");
  const { error } = await db.auth.updateUser({ password });
  if (error) fail(error.message.includes("different") ? "Kies een ander wachtwoord dan je huidige." : "Wachtwoord opslaan is niet gelukt.");
  const { data: staff } = await db.rpc("is_staff");
  redirect(staff ? "/ops" : "/portal");
}
