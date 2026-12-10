import "server-only";
import { siteOrigin } from "./origin";
import { serviceDb } from "./supabase";

/**
 * Finds the account for an e-mail address or sends a Supabase invitation. Service role: callers must check that
 * the signed-in user may add members to the organization before calling this.
 */
export async function findOrInviteUser(email: string): Promise<{ userId: string; invited: boolean } | { error: string }> {
  const admin = serviceDb();
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) return { error: error.message };
    const hit = data.users.find((u) => u.email?.toLowerCase() === email);
    if (hit) return { userId: hit.id, invited: false };
    if (data.users.length < 1000) break;
  }
  const { data, error } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo: `${await siteOrigin()}/auth/callback?next=/account/password` });
  if (error || !data.user) return { error: `invite failed: ${error?.message ?? "no user returned"}` };
  return { userId: data.user.id, invited: true };
}
