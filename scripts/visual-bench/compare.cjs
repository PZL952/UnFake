// biome-ignore-all lint: one-off benchmark helper (docs/benchmark/VISUAL_BENCH.md), not app code
const fs=require("node:fs");
const r=require(`${process.cwd()}/.cache/vb/results.json`);
const brands=["bugaboo","little-dutch","loop-earplugs","air-up","secrid"];
const tok={bugaboo:/bugaboo/,"little-dutch":/little-?dutch/,"loop-earplugs":/loop/,"air-up":/air-?up/,secrid:/secrid/};
const off={bugaboo:/(^|\.)bugaboo\.com$/,"little-dutch":/(^|\.)(little-dutch\.com|littledutch\.nl)$/,"loop-earplugs":/(^|\.)loopearplugs\.com$/,"air-up":/(^|\.)air-up\.com$/,secrid:/(^|\.)secrid\.com$/};
const reg=h=>{const p=h.split(".");const two=/^(com|co|net|org)\.[a-z]{2}$|^us\.com$/.test(p.slice(-2).join("."));return p.slice(two?-3:-2).join(".")};
const eng={};
for(const b of brands){eng[b]={all:new Set(),queue:new Set(),watch:new Set()};
 for(const d of ["baseline-reassessed-main","after-recheck"]){const f=`.cache/benchmark/${d}/${b}.json`;if(!fs.existsSync(f))continue;
  for(const c of require(`${process.cwd()}/${f}`).candidates){const k=reg(c.host);eng[b].all.add(k);const s=c.assessment?.score??0;if(s>=30)eng[b].queue.add(k);else if(s>=20)eng[b].watch.add(k);}}}
const out={};
for(const p of ["dataforseo","dataforseo_images","serpapi_exact","gcv"]){const s={};
 for(const x of r.filter(a=>a.provider===p)){if(!tok[x.brand].test(x.host)||off[x.brand].test(x.host))continue;const k=reg(x.host);(s[x.brand]??={})[k]=1;}
 out[p]={};for(const b of brands){const ks=Object.keys(s[b]||{});out[p][b]={n:ks.length,inQueue:ks.filter(k=>eng[b].queue.has(k)).length,seenNotQueued:ks.filter(k=>eng[b].all.has(k)&&!eng[b].queue.has(k)).length,newToEngine:ks.filter(k=>!eng[b].all.has(k))};}}
for(const p in out){console.log(p);for(const b in out[p]){const o=out[p][b];console.log(" ",b,"n",o.n,"queue",o.inQueue,"seen",o.seenNotQueued,"new",o.newToEngine.length)}}
fs.writeFileSync(".cache/vb/compare.json",JSON.stringify(out,null,1));
