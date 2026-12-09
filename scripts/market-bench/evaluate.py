"""Phase 2 metrics on the hand-labelled sample: design match (P/S vs O/A), copy detection, logo/name visibility, per marketplace."""
import json, re, collections, math
S = json.load(open(".cache/mb/sample.json")); L = {int(k): v for k, v in json.load(open(".cache/mb/labels.json")).items()}
D = json.load(open(".cache/mb/dino.json")); C = json.load(open(".cache/mb/copies.json"))
A = json.load(open(".cache/mb/aivision.json")); G = json.load(open(".cache/mb/gcvlogo.json"))
NAME = {"bugaboo": r"bugaboo", "little-dutch": r"little\s*dutch", "loop-earplugs": r"\bloop\b", "air-up": r"air\s*-?\s*up", "secrid": r"secrid"}
rows = [dict(r, lab=L[r["n"]]) for r in S if L.get(r["n"]) not in (None, "X")]
pos = lambda r: r["lab"] in ("P", "S")
def auc(scores):
    p = [s for s, y in scores if y]; n = [s for s, y in scores if not y]
    if not p or not n: return None
    return sum((a > b) + 0.5 * (a == b) for a in p for b in n) / (len(p) * len(n))
def wilson(k, n):
    if n == 0: return (0, 0)
    z = 1.96; p = k / n; d = 1 + z * z / n; c = (p + z * z / (2 * n)) / d; h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return (round(100 * (c - h)), round(100 * (c + h)))
def prf(pred, rs):
    tp = sum(1 for r in rs if pred(r) and pos(r)); fp = sum(1 for r in rs if pred(r) and not pos(r)); fn = sum(1 for r in rs if not pred(r) and pos(r))
    return {"precision": round(100 * tp / max(1, tp + fp), 1), "recall": round(100 * tp / max(1, tp + fn), 1), "tp": tp, "fp": fp, "fn": fn, "recallCI": wilson(tp, tp + fn)}
out = {"n": len(rows), "labels": collections.Counter(r["lab"] for r in rows)}
for kind in ("branded", "generic", None):
    rs = [r for r in rows if kind is None or r["kind"] == kind]
    key = kind or "all"
    m = {"n": len(rs), "designShare": round(100 * sum(map(pos, rs)) / len(rs), 1)}
    for model in ("dinov2", "dinov3"):
        sc = [(D[r["id"]][model], pos(r)) for r in rs if r["id"] in D]
        m[f"{model}_auc"] = round(auc(sc), 3) if auc(sc) else None
    m["sscd_auc"] = round(auc([(C[r["id"]]["sscd"], pos(r)) for r in rs if C.get(r["id"], {}).get("sscd")]) or 0, 3)
    m["ai_same_design"] = prf(lambda r: A.get(r["id"], {}).get("same_design") is True, [r for r in rs if r["id"] in A])
    m["copy_detected"] = sum(1 for r in rs if C.get(r["id"], {}).get("verdict", "no_copy") != "no_copy")
    m["ai_same_photo"] = sum(1 for r in rs if A.get(r["id"], {}).get("same_photo"))
    named = lambda r: bool(re.search(NAME[r["brand"]], (G.get(r["id"], {}).get("text", "") + " " + " ".join(G.get(r["id"], {}).get("logos", []))), re.I))
    m["name_or_logo_visible_gcv"] = {"P": sum(1 for r in rs if pos(r) and named(r)), "of_P": sum(map(pos, rs))}
    m["name_or_logo_visible_ai"] = {"P": sum(1 for r in rs if pos(r) and A.get(r["id"], {}).get("logo_or_name_visible")), "of_P": sum(1 for r in rs if pos(r) and r["id"] in A)}
    m["gcv_logo_hits"] = collections.Counter(l.split(":")[0] for r in rs for l in G.get(r["id"], {}).get("logos", [])).most_common(8)
    out[key] = m
# best DINO threshold at >=95% precision (all)
for model in ("dinov2", "dinov3"):
    sc = sorted([(D[r["id"]][model], pos(r)) for r in rows if r["id"] in D], reverse=True)
    best = None; tp = fp = 0; P = sum(y for _, y in sc)
    for s, y in sc:
        tp += y; fp += (not y)
        if tp / (tp + fp) >= 0.95: best = {"threshold": round(s, 3), "precision": round(100 * tp / (tp + fp), 1), "recall": round(100 * tp / P, 1)}
    out[f"{model}_at95precision"] = best
# per marketplace: design share and how many results name the brand in the title
pm = collections.defaultdict(lambda: collections.Counter())
for r in rows:
    pm[r["market"]][r["kind"] + ":" + ("P" if pos(r) else "O")] += 1
out["perMarket"] = {m: dict(v) for m, v in sorted(pm.items())}
json.dump(out, open(".cache/mb/eval.json", "w"), indent=1, default=str)
print(json.dumps({k: v for k, v in out.items() if k != "perMarket"}, indent=1, default=str))
