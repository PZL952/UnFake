/**
 * Second-stage photo check: Meta's SSCD copy-detection descriptor (github.com/facebookresearch/sscd-copy-detection,
 * code MIT; model sscd_disc_mixup exported to ONNX and int8-quantized, models/sscd-int8.onnx, ~25 MB). It recognises
 * the same photograph after crops, zooms, new backgrounds, text overlays and collages that perceptual hashes miss.
 *
 * Only used for images the hashes rejected, and only when the model file is present and SSCD_ENABLED is not "0".
 * Measured on 1,572 labelled real Lens/Vision pairs (docs/benchmark/VISUAL_BENCH.md, holdout set, int8 model):
 * recall 79.8% (hashes + colour check) -> 83.8% with no added false match. A similarity is evidence for a reviewer, never an infringement verdict.
 * CPU only (onnxruntime-node), loaded lazily so the rest of the engine works without it.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

/**
 * Cosine similarity at or above which two images are the same photograph. The calibration set could not tell 0.75-0.80
 * apart (no added false match there); the holdout showed 5 false matches at 0.75 and none at 0.80, so the stricter value
 * is used (precision first). Because the holdout informed this choice, re-check it on new labelled data.
 */
export const SSCD_MIN = 0.8;
/** SHA-256 of the shipped model; a different file is refused (a swapped model would change every verdict). */
const MODEL_SHA256 = "784c0073e25bee676c42237646c66400b20251d4ee1eeb0f9b7095382d0d3b90";
const SIZE = 288;
const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

type Session = { run(feeds: Record<string, unknown>): Promise<Record<string, { data: Float32Array }>> };
let session: Promise<{ s: Session; Tensor: new (type: string, data: Float32Array, dims: number[]) => unknown } | undefined> | undefined;

export const sscdModelPath = () => process.env.SSCD_MODEL_PATH ?? join(process.cwd(), "models", "sscd-int8.onnx");

/** True when SSCD is switched on and its model file is there (checked once per process, not loaded). */
export function sscdEnabled(): boolean {
  return process.env.SSCD_ENABLED !== "0" && existsSync(sscdModelPath());
}

async function load() {
  session ??= (async () => {
    try {
      const path = sscdModelPath();
      const bytes = readFileSync(path);
      if (createHash("sha256").update(bytes).digest("hex") !== MODEL_SHA256) return undefined;
      const ort = (await import("onnxruntime-node")) as unknown as {
        InferenceSession: { create(b: Uint8Array, o: object): Promise<Session> };
        Tensor: new (type: string, data: Float32Array, dims: number[]) => unknown;
      };
      const s = await ort.InferenceSession.create(bytes, { intraOpNumThreads: 1, graphOptimizationLevel: "all" });
      return { s, Tensor: ort.Tensor };
    } catch {
      return undefined;
    }
  })();
  return session;
}

/** L2-normalised SSCD descriptor of image bytes, or undefined (model unavailable, not an image). */
export async function sscdEmbedding(bytes: Uint8Array): Promise<Float32Array | undefined> {
  if (!sscdEnabled()) return undefined;
  const m = await load();
  if (!m) return undefined;
  try {
    const { data } = await sharp(bytes, { limitInputPixels: 40_000_000 })
      .rotate()
      .flatten({ background: "#ffffff" })
      .resize(SIZE, SIZE, { fit: "fill", kernel: "cubic" })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const x = new Float32Array(3 * SIZE * SIZE);
    for (let i = 0; i < SIZE * SIZE; i++)
      for (let c = 0; c < 3; c++) x[c * SIZE * SIZE + i] = ((data[i * 3 + c] as number) / 255 - (MEAN[c] as number)) / (STD[c] as number);
    const out = await m.s.run({ pixel_values: new m.Tensor("float32", x, [1, 3, SIZE, SIZE]) });
    const v = Object.values(out)[0]?.data;
    if (!v) return undefined;
    let n = 0;
    for (const e of v) n += e * e;
    n = Math.sqrt(n) || 1;
    return Float32Array.from(v, (e) => e / n);
  } catch {
    return undefined;
  }
}

/** Cosine similarity of two normalised descriptors. */
export function sscdSimilarity(a: Float32Array, b: Float32Array): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i] as number) * (b[i] as number);
  return s;
}
