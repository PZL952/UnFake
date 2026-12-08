import { HOME } from "../../content/home";
import type { Locale } from "../../i18n";
import { Logo } from "./parts";

/** Where we look: marks where available, set wordmarks for platforms without a public mark. */
const LOOK = ["Amazon", "bol", "aliexpress", "ebay", "Temu", "etsy", "Marktplaats", "vinted", "zalando", "alibabadotcom", "wish", "instagram", "facebook", "tiktok", "youtube", "pinterest", "meta", "googleads", "google", "shopify", "woocommerce", "wix"];
/** Where we report: hosts, registrars, shop platforms and payment providers. */
const REPORT = ["cloudflare", "godaddy", "namecheap", "hostinger", "ovh", "hetzner", "digitalocean", "shopify", "wordpress", "squarespace", "stripe", "paypal", "klarna", "adyen"];

/**
 * Two slow, edge-faded rows of marks (pause on hover, static for reduced motion). Server component: no JS.
 * The duplicated half is aria-hidden so screen readers hear each name once.
 */
export function SourceWall({ locale }: { locale: Locale }) {
  const t = HOME[locale].sources;
  return (
    <div className="space-y-8">
      {[LOOK, REPORT].map((row, r) => (
        <div key={t.rows[r]}>
          <p className="mb-4 text-[13.5px] font-[540] text-muted">{t.rows[r]}</p>
          <div className="uf-marquee relative">
            <div className={`uf-track flex items-center gap-10 motion-safe:w-max ${r === 1 ? "uf-rev" : ""}`}>
              {[0, 1].map((copy) => (
                <ul key={copy} aria-hidden={copy === 1 || undefined} className="flex items-center gap-10 text-ink/70">
                  {row.map((id) => (
                    <li key={id} className="flex h-8 shrink-0 items-center transition-colors hover:text-ink">
                      <Logo id={id} />
                    </li>
                  ))}
                </ul>
              ))}
            </div>
          </div>
        </div>
      ))}
      <p className="text-[12.5px] text-muted">{t.disclaimer}</p>
    </div>
  );
}
