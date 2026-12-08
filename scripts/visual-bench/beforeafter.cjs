// biome-ignore-all lint: one-off benchmark helper (docs/benchmark/VISUAL_BENCH.md), not app code
// Before/after per brand: queue, new queue domains and which sources found them, verified photo copies, cost, time.
const fs=require("node:fs");
const brands=process.argv.slice(2).length?process.argv.slice(2):["bugaboo","little-dutch","loop-earplugs","air-up","secrid"];
const beforeDir=b=>b==="bugaboo"?".cache/benchmark/baseline-reassessed-main":".cache/benchmark/after-recheck";
const VIS=new Set(["gcv_web_detection","serpapi_lens","reverse_ip"]);
const load=f=>JSON.parse(fs.readFileSync(f,"utf8"));
const q=r=>r.candidates.filter(c=>(c.assessment?.score??0)>=30);
const dom=c=>c.registrableDomain||c.host;
const out={};
for(const b of brands){
 const B=load(`${beforeDir(b)}/${b}.json`),A=load(`.cache/benchmark/visual-after/${b}.json`);
 const qb=new Set(q(B).map(dom)),qa=q(A);
 const newQ=qa.filter(c=>!qb.has(dom(c)));
 const srcOf=c=>{const s=new Set(c.provenance.map(p=>p.source));const vis=[...s].filter(x=>VIS.has(x));const other=[...s].filter(x=>!VIS.has(x));return other.length===0?`only:${vis.join("+")}`:vis.length?"both":"engine";};
 const tally={};for(const c of newQ){const k=srcOf(c);tally[k]=(tally[k]??0)+1;}
 const copies=c=>c.photoCheck?.matched;
 const cost=u=>Object.fromEntries((u||[]).filter(x=>x.estUsd>0).map(x=>[x.provider,+x.estUsd.toFixed(3)]));
 out[b]={candidates:[B.candidates.length,A.candidates.length],queue:[q(B).length,qa.length],queueDomains:[qb.size,new Set(qa.map(dom)).size],
  newQueueEntries:newQ.length,newQueueBySource:tally,lostQueueDomains:[...qb].filter(d=>!qa.some(c=>dom(c)===d)),
  verifiedCopies:[B.candidates.filter(copies).length,A.candidates.filter(copies).length],
  sscdCopies:A.candidates.filter(c=>c.photoCheck?.matched&&c.photoCheck?.via==="sscd").length,
  providerImageCopies:A.candidates.filter(c=>c.photoCheck?.matched&&c.photoCheck?.source==="provider_image").length,
  reverseIp:A.metrics.reverseIp, searchErrors:A.metrics.searchErrors,
  cost:[cost(B.usage),cost(A.usage)],seconds:[B.seconds,A.seconds],engine:A.metrics.engineVersion,
  newQueueSample:newQ.slice(0,40).map(c=>({url:c.url,score:c.assessment?.score,cat:c.assessment?.category,src:srcOf(c),photo:c.photoCheck?.verdict,title:(c.page?.title||c.title||"").slice(0,70)}))};
}
fs.writeFileSync(".cache/benchmark/visual-after/beforeafter.json",JSON.stringify(out,null,1));
for(const b in out){const o=out[b];console.log(b,JSON.stringify({...o,newQueueSample:undefined,lostQueueDomains:o.lostQueueDomains.length}));}
