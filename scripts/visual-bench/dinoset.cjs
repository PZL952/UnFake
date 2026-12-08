// biome-ignore-all lint: one-off benchmark helper (docs/benchmark/VISUAL_BENCH.md), not app code
const fs=require("node:fs");const rows=require(`${process.cwd()}/.cache/vb/results.json`);const v=require(`${process.cwd()}/.cache/vb/verify.json`);const refs=require(`${process.cwd()}/.cache/vb/refs.json`);
const find=(p,ref,rank)=>rows.find(r=>r.provider===p&&r.ref===ref&&r.rank===rank);
const lensNo=v.filter(o=>o.provider==="serpapi_exact"&&o.verdict==="no_copy");const ln=lensNo.filter((_,i)=>i%Math.floor(lensNo.length/16)===0).slice(0,16);
const gcvNo=v.filter(o=>o.provider==="gcv"&&o.verdict==="no_copy");const gn=gcvNo.filter((_,i)=>i%Math.floor(gcvNo.length/12)===0).slice(0,12);
const pairs=[];
const sameL=[0,3,5,6,8,9,11,12,13,14];
ln.forEach((o,k)=>pairs.push({cls:sameL.includes(k)?"same_photo_hand":"other_photo_same_product",p:"serpapi_exact",ref:o.ref,rank:o.rank}));
gn.forEach((o,k)=>{if(k===7||k===11)return;pairs.push({cls:k===2?"related_product":"other_photo_same_product",p:"gcv",ref:o.ref,rank:o.rank})});
const cp=v.filter(o=>["near_duplicate","modified_copy","exact_file"].includes(o.verdict));cp.filter((_,i)=>i%Math.floor(cp.length/60)===0).slice(0,60).forEach(o=>pairs.push({cls:"same_photo_hash",p:o.provider,ref:o.ref,rank:o.rank}));
(async()=>{for(const [i,x] of pairs.entries()){const r=find(x.p,x.ref,x.rank);x.file=`/home/user/UnFake/.cache/vb/thumbs/${i}.img`;try{const b=Buffer.from(await (await fetch(r.image,{signal:AbortSignal.timeout(10000)})).arrayBuffer());fs.writeFileSync(x.file,b)}catch{x.file=null}}
fs.writeFileSync(".cache/vb/dinopairs.json",JSON.stringify(pairs));
const files=[...refs.map(r=>`/home/user/UnFake/${r.file}`),...pairs.filter(p=>p.file).map(p=>p.file)];fs.writeFileSync(".cache/vb/dinofiles.json",JSON.stringify(files));console.log(pairs.length)})();
