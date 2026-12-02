import { isWithinDomains } from "../discovery/normalize";
import { PLATFORM_DOMAINS } from "../discovery/score";

/**
 * Big marketplaces and social platforms (bol, Amazon, Alibaba, Instagram, …) are safe to open with one click;
 * a listing there is not a suspect site itself. Every other URL stays defanged.
 */
export function isPlatformUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return (u.protocol === "https:" || u.protocol === "http:") && isWithinDomains(u.hostname, PLATFORM_DOMAINS);
  } catch {
    return false;
  }
}
