import "server-only";
import { cookies } from "next/headers";
import { requireMember } from "@/lib/auth";
import { LANG_COOKIE } from "@/site/i18n";
import { DICTS, fmtDay, fmtDayTime, type PortalLocale } from "./i18n";

export async function portalLocale(): Promise<PortalLocale> {
  return (await cookies()).get(LANG_COOKIE)?.value === "en" ? "en" : "nl";
}

/** Everything a portal page needs: RLS-bound client, membership, locale and copy. */
export async function portal() {
  const m = await requireMember();
  const locale = await portalLocale();
  return { ...m, locale, t: DICTS[locale], day: fmtDay(locale), dayTime: fmtDayTime(locale) };
}
