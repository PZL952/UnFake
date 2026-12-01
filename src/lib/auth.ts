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

export interface Membership {
  orgId: string;
  orgName: string;
  role: "viewer" | "approver";
}

/**
 * Require a signed-in customer user and pick the organization to show (?org= when the user belongs to
 * several). Data access still goes through RLS: the membership only chooses what to display.
 */
export async function requireMember(orgParam?: string) {
  const db = await userDb();
  const { data } = await db.auth.getUser();
  if (!data.user) redirect("/login");
  const { data: rows } = await db.from("org_members").select("org_id, role, organizations(name)").eq("user_id", data.user.id);
  const memberships: Membership[] = (rows ?? []).map((r) => ({
    orgId: r.org_id,
    orgName: (r.organizations as unknown as { name: string } | null)?.name ?? "",
    role: r.role as Membership["role"],
  }));
  if (!memberships.length) {
    const { data: isStaff } = await db.rpc("is_staff");
    redirect(isStaff ? "/ops" : "/login?error=no-access");
  }
  const current = memberships.find((m) => m.orgId === orgParam) ?? (memberships[0] as Membership);
  return { db, user: data.user, memberships, current };
}
