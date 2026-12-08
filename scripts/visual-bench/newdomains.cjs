// biome-ignore-all lint: one-off benchmark helper (docs/benchmark/VISUAL_BENCH.md), not app code
// Brand-named domains present after but not before, by source, with what the engine made of them.
const fs=require("node:fs");
const B=process.env.BEFORE_DIR??".cache/benchmark/vb-before",A=process.env.AFTER_DIR??".cache/benchmark/vb-after";
const VIS=new Set(["gcv_web_detection","serpapi_lens","reverse_ip"]);
for(const b of process.argv.slice(2)){
 const before=JSON.parse(fs.readFileSync(`${B}/${b}.json`)),after=JSON.parse(fs.readFileSync(`${A}/${b}.json`));
 const toks=after.brand.domainTokens.map(t=>t.replace(/-/g,""));
 const off=new Set(after.brand.officialDomains);
 const named=c=>{const d=(c.registrableDomain||c.host).replace(/-/g,"");return toks.some(t=>d.includes(t))&&!off.has(c.registrableDomain);};
 const seen=new Set(before.candidates.filter(named).map(c=>c.registrableDomain));
 const by={};
 for(const c of after.candidates.filter(named)){if(seen.has(c.registrableDomain))continue;const d=c.registrableDomain;const o=(by[d]??={src:new Set(),best:0,cat:"",ret:""});
  c.provenance.forEach(p=>o.src.add(VIS.has(p.source)?p.source:(p.source==="dataforseo_search_by_image"?"dfs_image":"engine")));
  const s=c.assessment?.score??0;if(s>=o.best){o.best=s;o.cat=c.assessment?.category;o.ret=c.retrieval;}}
 const rows=Object.entries(by);
 const t={total:rows.length,queue:rows.filter(([,o])=>o.best>=30).length,watch:rows.filter(([,o])=>o.best>=20&&o.best<30).length,notInspected:rows.filter(([,o])=>o.ret==="not_inspected").length,
  onlyVisual:rows.filter(([,o])=>[...o.src].every(s=>VIS.has(s))).length,dfsImage:rows.filter(([,o])=>o.src.has("dfs_image")).length,reverseIp:rows.filter(([,o])=>o.src.has("reverse_ip")).length};
 console.log(b,JSON.stringify(t));
 if(process.env.LIST)for(const [d,o] of rows)console.log("  ",d,o.best,o.cat,o.ret,[...o.src].join("+"));
}
