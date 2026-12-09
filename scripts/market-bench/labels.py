"""Parse docs/benchmark/market-labels/labels.txt into .cache/mb/labels.json {sample n: label}."""
import json
s = json.load(open(".cache/mb/sample.json"))
by = {}
for r in s: by.setdefault(r["brand"], []).append(r)
out = {}
for line in open("docs/benchmark/market-labels/labels.txt"):
    if line.startswith("#") or not line.strip(): continue
    brand, *parts = line.split()
    for p in parts:
        rng, lab = p.split(":")
        a, b = (rng.split("-") + [rng])[:2]
        for i in range(int(a), int(b) + 1): out[by[brand][i]["n"]] = lab
missing = [r["n"] for r in s if r["n"] not in out]
json.dump(out, open(".cache/mb/labels.json", "w"))
from collections import Counter
print(len(out), "labelled; missing", missing[:10], Counter(out.values()))
