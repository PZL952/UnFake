"""DINOv3 ViT-S/16 embeddings (CLS token, L2-normalised) for image files, via onnxruntime on CPU. Benchmark only."""
import json, sys
import numpy as np, onnxruntime as ort
from PIL import Image
sess = ort.InferenceSession("/home/user/models/dinov3/model.onnx", providers=["CPUExecutionProvider"])
mean = np.array([0.485, 0.456, 0.406], dtype=np.float32); std = np.array([0.229, 0.224, 0.225], dtype=np.float32)
def emb(path):
    im = Image.open(path).convert("RGBA")
    bg = Image.new("RGBA", im.size, (255, 255, 255, 255)); bg.alpha_composite(im)
    x = np.asarray(bg.convert("RGB").resize((224, 224), Image.BICUBIC), dtype=np.float32) / 255.0
    x = ((x - mean) / std).transpose(2, 0, 1)[None]
    out = sess.run(None, {sess.get_inputs()[0].name: x})
    v = out[1][0] if len(out) > 1 and out[1].ndim == 2 else out[0][0, 0]
    return (v / np.linalg.norm(v)).tolist()
res = {}
for p in json.load(open(sys.argv[1])):
    try: res[p] = emb(p)
    except Exception as e: res[p] = None
json.dump(res, open(sys.argv[2], "w"))
print(len(res), sum(v is not None for v in res.values()))
