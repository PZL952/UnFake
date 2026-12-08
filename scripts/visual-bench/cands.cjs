// Downloads the top-10 image of every Lens/Vision hit (as verified by verify.ts) to .cache/vb/cand/ for offline comparison tests.
const fs = require("node:fs");
const rows = require(`${process.cwd()}/.cache/vb/results.json`);
const v = require(`${process.cwd()}/.cache/vb/verify.json`);
fs.mkdirSync(".cache/vb/cand", { recursive: true });
(async () => {
  const todo = v.filter((o) => o.verdict !== "unverifiable");
  let i = 0;
  const work = async () => {
    while (i < todo.length) {
      const o = todo[i++];
      const f = `.cache/vb/cand/${o.provider}_${o.ref}_${o.rank}.img`;
      if (fs.existsSync(f)) continue;
      const r = rows.find((x) => x.provider === o.provider && x.ref === o.ref && x.rank === o.rank);
      try {
        const res = await fetch(r.image, { signal: AbortSignal.timeout(10000) });
        if (res.ok) fs.writeFileSync(f, Buffer.from(await res.arrayBuffer()));
      } catch {}
    }
  };
  await Promise.all(Array.from({ length: 8 }, work));
  console.log(fs.readdirSync(".cache/vb/cand").length);
})();
