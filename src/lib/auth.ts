import "server-only";
import { cookies } from "next/headers";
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
  role: "admin" | "approver" | "viewer";
}

export const ORG_COOKIE = "unfake_org";

/**
 * Require a signed-in customer user and pick the organization to show (explicit argument, else the org cookie,
 * else the first membership). Data access still goes through RLS and the portal_* views: the membership only
 * chooses what to display, and every query also filters on current.orgId.
 */
export async function requireMember(orgParam?: string) {
  const db = await userDb();
  const { data } = await db.auth.getUser();
  if (!data.user) redirect("/login");
  const [{ data: rows }, { data: orgs }] = await Promise.all([
    db.from("org_members").select("org_id, role").eq("user_id", data.user.id),
    db.from("portal_organizations").select("id, name"),
  ]);
  const names = new Map((orgs ?? []).map((o) => [o.id, o.name]));
  const memberships: Membership[] = (rows ?? []).map((r) => ({ orgId: r.org_id, orgName: names.get(r.org_id) ?? "", role: r.role as Membership["role"] }));
  if (!memberships.length) {
    const { data: isStaff } = await db.rpc("is_staff");
    redirect(isStaff ? "/ops" : "/login?error=no-access");
  }
  const cookieOrg = orgParam ? undefined : (await cookies()).get(ORG_COOKIE)?.value;
  const current = memberships.find((m) => m.orgId === (orgParam ?? cookieOrg)) ?? (memberships[0] as Membership);
  return { db, user: data.user, memberships, current };
}

/** Roles that may decide on takedowns (approve, reject, ask for information). */
export const canDecide = (role: Membership["role"]) => role === "admin" || role === "approver";
