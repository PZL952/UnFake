"""Contact sheets for hand labels: per brand, the brand's official reference photos on top, then numbered listing thumbnails."""
import json, sys, os
from PIL import Image, ImageDraw
rows = json.load(open(".cache/mb/sample.json"))
refs = json.load(open(".cache/vb/refs.json"))
os.makedirs(".cache/mb/sheets", exist_ok=True)
T = 150; COLS = 8
def tile(path):
    try:
        im = Image.open(path).convert("RGB"); im.thumbnail((T, T)); c = Image.new("RGB", (T, T), "white"); c.paste(im, ((T - im.width) // 2, (T - im.height) // 2)); return c
    except Exception:
        return Image.new("RGB", (T, T), "grey")
by = {}
for r in rows: by.setdefault(r["brand"], []).append(r)
for brand, items in by.items():
    brefs = [r for i, r in enumerate(refs) if r["brand"] == brand and i not in (30, 31)][:8]
    for s in range(0, len(items), 48):
        chunk = items[s:s + 48]
        n = len(chunk); h = T + 20 + ((n + COLS - 1) // COLS) * (T + 16)
        sheet = Image.new("RGB", (COLS * (T + 4), h), "white"); d = ImageDraw.Draw(sheet)
        for k, r in enumerate(brefs): sheet.paste(tile(r["file"]), (k * (T + 4), 0))
        d.line([(0, T + 8), (COLS * (T + 4), T + 8)], fill="red", width=3)
        for k, r in enumerate(chunk):
            x = (k % COLS) * (T + 4); y = T + 20 + (k // COLS) * (T + 16)
            sheet.paste(tile(r.get("file", "")), (x, y)); d.text((x + 2, y + T), str(s + k), fill="black")
        sheet.save(f".cache/mb/sheets/{brand}_{s // 48}.jpg", quality=80)
print({b: len(v) for b, v in by.items()})
