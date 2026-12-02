import Link from "next/link";
import { Badge, Card, Defanged, fmtDate } from "@/components/ui";
import { type AuthenticityFacts, type EvidenceStrength, IDENTIFIER_LABEL, SPECIFIC_KINDS } from "@/discovery/siteIds";

const TONE: Record<EvidenceStrength, "red" | "amber" | "gray" | "green" | "blue"> = { strong: "red", medium: "amber", weak: "gray", info: "blue", exculpatory: "green" };
const LABEL: Record<EvidenceStrength, string> = { strong: "strong", medium: "medium", weak: "weak", info: "context", exculpatory: "points to brand" };

/** A source: a page URL (defanged) or a lookup ("dns:…", "tls:…"). */
function Source({ s }: { s: string }) {
  return /^https?:\/\//.test(s) ? <Defanged url={s} /> : <span className="mono">{s.replace(/\./g, "[.]")}</span>;
}

/** Evidence, identifiers and legal pages from the website authenticity analysis. Observed facts; the operator decides. */
export function AuthenticityCard({ facts }: { facts: AuthenticityFacts }) {
  const specific = facts.identifiers.filter((i) => SPECIFIC_KINDS.has(i.kind) && i.kind !== "legal_text");
  const context = facts.identifiers.filter((i) => !SPECIFIC_KINDS.has(i.kind));
  return (
    <Card title="Website authenticity">
      <p className="text-xs text-stone-500">Analyzed {fmtDate(facts.analyzedAt)}. Compared with the brand&apos;s official site and other suspects. No single item is proof: confirm before any enforcement.</p>
      {facts.evidence.length ? (
        <ul className="mt-3 space-y-3 text-sm">
          {facts.evidence.map((e) => (
            <li key={`${e.kind}|${e.summary}`} className="border-l-2 border-stone-200 pl-3">
              <div className="flex flex-wrap items-center gap-2"><Badge tone={TONE[e.strength]}>{LABEL[e.strength]}</Badge><span className="font-medium">{e.summary}</span></div>
              <p className="mt-1 text-stone-600">{e.relevance}</p>
              <div className="mt-1 text-xs text-stone-500">
                {fmtDate(e.observedAt)} · {e.sources.map((s) => <div key={s}><Source s={s} /></div>)}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-stone-500">No contradictions, copies or shared identifiers found.</p>
      )}
      {specific.length > 0 && (
        <>
          <p className="mt-4 text-sm font-medium">Identifiers (click to find other sites with the same value)</p>
          <ul className="mt-1 space-y-0.5 text-sm">
            {specific.map((i) => (
              <li key={`${i.kind}|${i.value}`}>
                <span className="text-stone-500">{IDENTIFIER_LABEL[i.kind]}:</span>{" "}
                <Link className="link mono" href={`/ops/identifiers?q=${encodeURIComponent(i.value)}`}>{i.value.length > 40 ? `${i.value.slice(0, 40)}…` : i.value}</Link>
              </li>
            ))}
          </ul>
        </>
      )}
      {context.length > 0 && (
        <p className="mt-3 text-xs text-stone-500">
          Context (shared by many unrelated sites): {context.map((i) => `${IDENTIFIER_LABEL[i.kind]} ${i.value}`).join(" · ")}
        </p>
      )}
      {facts.cert && (
        <p className="mt-2 text-xs text-stone-500">
          TLS certificate: {facts.cert.issuer ?? "unknown issuer"}, {facts.cert.valid ? "valid" : "not valid for this name"}, {facts.cert.validFrom?.slice(0, 10)} to {facts.cert.validTo?.slice(0, 10)}, {facts.cert.sanCount} name(s)
        </p>
      )}
      {facts.legalPages.length > 0 && (
        <div className="mt-3 text-xs text-stone-500">
          Legal pages read:
          {facts.legalPages.map((p) => (
            <div key={p.url}>
              {p.type}: <Source s={p.url} /> {p.error ? `(${p.error})` : `(${p.words} words)`}
            </div>
          ))}
        </div>
      )}
      {(facts.entities.length > 0 || facts.countries.length > 0) && (
        <p className="mt-2 text-xs text-stone-500">
          {facts.entities.length > 0 && <>Companies named: {facts.entities.join(", ")}. </>}
          {facts.countries.length > 0 && <>Countries in address/phone details: {facts.countries.join(", ")}.</>}
        </p>
      )}
    </Card>
  );
}
