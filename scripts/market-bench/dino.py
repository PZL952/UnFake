"""DINOv2-small and DINOv3 ViT-S/16 (ONNX, CPU): max cosine of each sampled listing thumbnail to the brand's reference photos."""
import json, numpy as np, onnxruntime as ort
from PIL import Image
mean = np.array([0.485, 0.456, 0.406], dtype=np.float32); std = np.array([0.229, 0.224, 0.225], dtype=np.float32)
models = {"dinov2": "/home/user/models/dinov2/model.onnx", "dinov3": "/home/user/models/dinov3/model.onnx"}
def prep(path):
    im = Image.open(path).convert("RGBA"); bg = Image.new("RGBA", im.size, (255, 255, 255, 255)); bg.alpha_composite(im)
    x = np.asarray(bg.convert("RGB").resize((224, 224), Image.BICUBIC), dtype=np.float32) / 255.0
    return ((x - mean) / std).transpose(2, 0, 1)[None]
def embed(sess, path):
    out = sess.run(None, {sess.get_inputs()[0].name: prep(path)})
    v = out[1][0] if len(out) > 1 and out[1].ndim == 2 else out[0][0, 0]
    return v / np.linalg.norm(v)
refs = [dict(r, i=i) for i, r in enumerate(json.load(open(".cache/vb/refs.json"))) if i not in (30, 31)]
sample = json.load(open(".cache/mb/sample.json"))
res = {}
for name, path in models.items():
    sess = ort.InferenceSession(path, providers=["CPUExecutionProvider"])
    R = {r["i"]: embed(sess, r["file"]) for r in refs}
    for s in sample:
        try: e = embed(sess, s["file"])
        except Exception: continue
        res.setdefault(s["id"], {})[name] = float(max(float(e @ R[r["i"]]) for r in refs if r["brand"] == s["brand"]))
json.dump(res, open(".cache/mb/dino.json", "w"))
print(len(res))
