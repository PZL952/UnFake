"use server";
import { redirect } from "next/navigation";
import { userDb } from "@/lib/supabase";

const s = (f: FormData, k: string) => {
  const v = f.get(k);
  return typeof v === "string" ? v.trim() : "";
};

/** Customer approval. approve_case() checks the approver role and the case status in the database. */
export async function approveCase(form: FormData) {
  const db = await userDb();
  const id = s(form, "id");
  if (s(form, "confirm") !== "on") redirect(`/portal/cases/${id}?error=${encodeURIComponent("Vink aan dat je akkoord gaat.")}`);
  const { error } = await db.rpc("approve_case", { p_case: id, p_note: s(form, "note").slice(0, 1000) || undefined });
  if (error) redirect(`/portal/cases/${id}?error=${encodeURIComponent(error.message.includes("not allowed") ? "Je account mag geen zaken goedkeuren." : "Goedkeuren is niet gelukt. Ververs de pagina en probeer het opnieuw.")}`);
  redirect(`/portal/cases/${id}?approved=1`);
}
