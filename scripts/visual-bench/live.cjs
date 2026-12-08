// biome-ignore-all lint: one-off benchmark helper (docs/benchmark/VISUAL_BENCH.md), not app code
const dns=require("node:dns").promises;const c=require(`${process.cwd()}/.cache/vb/compare.json`);
const all=new Map();for(const p in c)for(const b in c[p])for(const d of c[p][b].newToEngine){const k=`${b}|${d}`;all.set(k,[...(all.get(k)||[]),p]);}
(async()=>{const res={};await Promise.all([...all.keys()].map(async k=>{const d=k.split("|")[1];try{const a=await dns.resolve4(d);res[k]={a,prov:all.get(k)};}catch(e){res[k]={a:null,err:e.code,prov:all.get(k)};}}));
require("node:fs").writeFileSync(".cache/vb/live.json",JSON.stringify(res,null,1));
const s={};for(const[_k,v] of Object.entries(res)){for(const p of v.prov){s[p]??={live:0,dead:0};s[p][v.a?"live":"dead"]++;}}console.log(Object.keys(res).length,s);
const ips={};for(const[_k,v] of Object.entries(res))if(v.a)for(const ip of v.a)ips[ip]=(ips[ip]||0)+1;console.log(Object.entries(ips).sort((a,b)=>b[1]-a[1]).slice(0,15));})();
