import { Btn, Callout, EmptyState, KeyValues, PageHeader, Panel, StatusDot } from "@/components/app/ui";
import { authorizationValid } from "@/ops/caseFlow";
import { portal } from "@/portal/context";
import { sendMessage } from "../actions";

export const metadata = { title: "Merk & producten" };

type Product = { name?: string; gtin?: string; price?: number; image?: string };

const list = (xs: string[] | null | undefined, empty: string) =>
  xs?.length ? <ul className="space-y-0.5">{xs.map((x) => <li key={x} className="mono">{x}</li>)}</ul> : <span className="text-muted">{empty}</span>;

export default async function Assets({ searchParams }: { searchParams: Promise<{ sent?: string; error?: string }> }) {
  const sp = await searchParams;
  const { db, current, t, locale } = await portal();
  const [{ data: brands }, { data: auths }, { data: cases }] = await Promise.all([
    db.from("portal_brands").select("*").eq("org_id", current.orgId).order("name"),
    db.from("authorizations").select("brand_id, ip_rights, valid_from, valid_until, revoked_at").eq("org_id", current.orgId),
    db.from("portal_cases").select("brand_id, status").eq("org_id", current.orgId).limit(2000),
  ]);
  const money = (n: number) => n.toLocaleString(locale === "nl" ? "nl-NL" : "en-GB", { style: "currency", currency: "EUR" });
  return (
    <>
      <PageHeader title={t.assets.title} description={t.assets.description} />
      <div className="space-y-6">
        {sp.sent && <Callout tone="ok">{t.assets.proposed}</Callout>}
        {!brands?.length && <Panel><EmptyState title={t.assets.noBrands} /></Panel>}
        {(brands ?? []).map((b) => {
          const rights = (auths ?? []).filter((a) => a.brand_id === b.id && authorizationValid(a)).map((a) => a.ip_rights).filter(Boolean) as string[];
          const products = (Array.isArray(b.products) ? b.products : []) as Product[];
          const open = (cases ?? []).filter((c) => c.brand_id === b.id && !["removed", "closed", "withdrawn", "rejected"].includes(c.status ?? "")).length;
          return (
            <section key={b.id} className="space-y-4">
              <h2 className="text-[17px] tracking-[-0.01em]">{b.name}</h2>
              <div className="grid gap-6 lg:grid-cols-2">
                <Panel title={t.assets.brand}>
                  <KeyValues wide rows={[
                    [t.assets.names, [b.name, ...(b.aliases ?? [])].join(", ")],
                    [t.assets.official, list(b.official_domains, t.assets.none)],
                    [t.assets.countries, (b.countries ?? []).join(", ") || t.assets.none],
                    [t.assets.monitoring, <StatusDot key="m" tone={b.monitoring_enabled ? "ok" : "muted"}>{b.monitoring_enabled ? t.assets.monitoringOn(b.monitoring_interval_hours ?? 24) : t.assets.monitoringOff}</StatusDot>],
                    [t.overview.metrics.active[0], open],
                  ]} />
                </Panel>
                <Panel title={t.assets.rights} description={t.assets.rightsNote}>
                  <KeyValues wide rows={[
                    [t.assets.rights, rights.length ? rights.join("; ") : <span key="n" className="text-muted">{t.assets.none}</span>],
                    [t.assets.authorized, list(b.authorized_domains, t.assets.none)],
                  ]} />
                </Panel>
              </div>
              <Panel title={t.assets.products} flush>
                {products.length ? (
                  <table className="tbl-flush tbl-dense">
                    <thead><tr><th>{t.assets.productCols.name}</th><th className="hidden sm:table-cell">{t.assets.productCols.gtin}</th><th className="text-right">{t.assets.productCols.price}</th><th className="hidden md:table-cell">{t.assets.productCols.photo}</th></tr></thead>
                    <tbody>
                      {products.slice(0, 200).map((p, i) => (
                        // biome-ignore lint/suspicious/noArrayIndexKey: product lines have no id
                        <tr key={i}>
                          <td>{p.name}</td>
                          <td className="mono hidden sm:table-cell">{p.gtin ?? "–"}</td>
                          <td className="num text-right">{p.price ? money(p.price) : "–"}</td>
                          <td className="hidden md:table-cell">{p.image ? <a className="link text-[12px]" href={p.image} target="_blank" rel="noopener noreferrer">{new URL(p.image).hostname}</a> : <span className="text-muted">–</span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="px-4 py-5 text-[13px] text-muted">{t.assets.noProducts}</p>
                )}
              </Panel>
            </section>
          );
        })}
        <Panel title={t.assets.propose}>
          <form action={sendMessage} className="space-y-3">
            <input type="hidden" name="kind" value="asset_change" />
            <input type="hidden" name="back" value="/portal/assets" />
            <label className="sr-only" htmlFor="asset">{t.assets.propose}</label>
            <textarea id="asset" name="body" rows={3} required maxLength={4000} placeholder={t.assets.proposePlaceholder} />
            <Btn variant="primary">{t.common.send}</Btn>
          </form>
        </Panel>
        <p className="text-[12px] text-subtle">{t.overview.coverageNote}</p>
      </div>
    </>
  );
}
