// biome-ignore-all lint: one-off benchmark helper (docs/benchmark/VISUAL_BENCH.md), not app code
// New-to-engine brand-in-domain sites per provider, with DataForSEO's image block counted; optional ref exclusion.
const c=require(`${process.cwd()}/.cache/vb/compare.json`);
const r=require(`${process.cwd()}/.cache/vb/results.json`);
const skip=new Set((process.argv[2]||"").split(",").filter(Boolean).map(Number));
const reg=h=>{const p=h.split(".");const two=/^(com|co|net|org)\.[a-z]{2}$|^us\.com$/.test(p.slice(-2).join("."));return p.slice(two?-3:-2).join(".")};
const sets={};
for(const p of ["dataforseo","dataforseo_images","serpapi_exact","gcv"]){sets[p]=new Set();
 for(const b in c[p]){const nw=new Set(c[p][b].newToEngine);
  for(const x of r.filter(a=>a.provider===p&&a.brand===b&&!skip.has(a.ref))){const k=reg(x.host);if(nw.has(k))sets[p].add(k);}}}
const dfs=new Set([...sets.dataforseo,...sets.dataforseo_images]);
const all=new Set([...dfs,...sets.serpapi_exact,...sets.gcv]);
const only=(a,...o)=>[...a].filter(k=>!o.some(s=>s.has(k))).length;
console.log({dfs_organic:sets.dataforseo.size,dfs_images:sets.dataforseo_images.size,dfs_all:dfs.size,lens:sets.serpapi_exact.size,vision:sets.gcv.size,union:all.size,
 lens_only:only(sets.serpapi_exact,dfs,sets.gcv),vision_only:only(sets.gcv,dfs,sets.serpapi_exact),dfs_only:only(dfs,sets.serpapi_exact,sets.gcv),
 dfs_plus_vision:new Set([...dfs,...sets.gcv]).size, lens_missed_by_dfs_vision:only(sets.serpapi_exact,dfs,sets.gcv)});
