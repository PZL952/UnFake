"""Scores every pair in .cache/vb/pairset.json with SSCD, SIFT+RANSAC, ORB+RANSAC and DINOv3 (benchmark only, CPU)."""
import json, sys, time
import numpy as np, cv2, torch
from PIL import Image
import onnxruntime as ort

pairs = json.load(open(".cache/vb/pairset.json"))
MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32); STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)

def rgb(path):
    im = Image.open(path).convert("RGBA"); bg = Image.new("RGBA", im.size, (255, 255, 255, 255)); bg.alpha_composite(im)
    return bg.convert("RGB")

sscd = torch.jit.load("/home/user/models/sscd/sscd_disc_mixup.torchscript.pt").eval()
dino = ort.InferenceSession("/home/user/models/dinov3/model.onnx", providers=["CPUExecutionProvider"])
cache = {}
def embeds(path):
    if path in cache: return cache[path]
    im = rgb(path)
    x = np.asarray(im.resize((288, 288), Image.BICUBIC), dtype=np.float32) / 255.0
    x = ((x - MEAN) / STD).transpose(2, 0, 1)[None]
    with torch.no_grad(): s = sscd(torch.from_numpy(x))[0].numpy()
    y = np.asarray(im.resize((224, 224), Image.BICUBIC), dtype=np.float32) / 255.0
    y = ((y - MEAN) / STD).transpose(2, 0, 1)[None]
    out = dino.run(None, {dino.get_inputs()[0].name: y}); d = out[1][0] if len(out) > 1 and out[1].ndim == 2 else out[0][0, 0]
    g = np.asarray(im.convert("L")); h, w = g.shape; f = 512 / max(h, w)
    if f < 1: g = cv2.resize(g, (int(w * f), int(h * f)), interpolation=cv2.INTER_AREA)
    elif max(h, w) < 256: g = cv2.resize(g, (int(w * 2), int(h * 2)), interpolation=cv2.INTER_CUBIC)
    r = (s / np.linalg.norm(s), d / np.linalg.norm(d), g); cache[path] = r; return r

sift = cv2.SIFT_create(nfeatures=1500); orb = cv2.ORB_create(nfeatures=1500)
def inliers(det, norm, a, b, ratio):
    ka, da = det.detectAndCompute(a, None); kb, db = det.detectAndCompute(b, None)
    if da is None or db is None or len(ka) < 4 or len(kb) < 4: return 0
    m = cv2.BFMatcher(norm).knnMatch(da, db, k=2)
    good = [x[0] for x in m if len(x) == 2 and x[0].distance < ratio * x[1].distance]
    if len(good) < 4: return 0
    src = np.float32([ka[g.queryIdx].pt for g in good]); dst = np.float32([kb[g.trainIdx].pt for g in good])
    # Similarity transform (scale + rotation + translation + optional mirror handled separately): copies are resized/cropped, not warped.
    M, mask = cv2.estimateAffinePartial2D(src, dst, method=cv2.RANSAC, ransacReprojThreshold=5.0)
    return int(mask.sum()) if mask is not None else 0

t = {"sscd": 0.0, "sift": 0.0, "orb": 0.0}
for i, p in enumerate(pairs):
    try:
        a = embeds(p["refFile"]); b = embeds(p["file"])
    except Exception as e:
        p["err"] = str(e)[:80]; continue
    p["sscd"] = float(a[0] @ b[0]); p["dino"] = float(a[1] @ b[1])
    t0 = time.time(); s1 = inliers(sift, cv2.NORM_L2, a[2], b[2], 0.75)
    s2 = inliers(sift, cv2.NORM_L2, cv2.flip(a[2], 1), b[2], 0.75); t["sift"] += time.time() - t0
    p["sift"] = max(s1, s2)
    t0 = time.time(); p["orb"] = max(inliers(orb, cv2.NORM_HAMMING, a[2], b[2], 0.8), inliers(orb, cv2.NORM_HAMMING, cv2.flip(a[2], 1), b[2], 0.8)); t["orb"] += time.time() - t0
    if i % 200 == 0: print(i, flush=True)
json.dump(pairs, open(".cache/vb/pairscores.json", "w"))
print("seconds per pair", {k: round(v / len(pairs), 4) for k, v in t.items()})
