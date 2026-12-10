import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

// The image fetch is mocked: nothing is downloaded.
const fetched = vi.hoisted(() => ({ next: null as null | { ok: boolean; status: number; data?: Buffer; truncated: boolean; contentType: string } }));
vi.mock("../src/discovery/safeFetch", () => ({ safeFetch: async () => fetched.next }));

import { Budget } from "../src/discovery/budget";
import { prepareImage } from "../src/discovery/marketSweep";

describe("images for the AI design check", () => {
  it("re-encodes a large official PNG as a small JPEG", async () => {
    const png = await sharp({ create: { width: 3000, height: 2000, channels: 4, background: { r: 10, g: 20, b: 30, alpha: 0.5 } } }).png().toBuffer();
    fetched.next = { ok: true, status: 200, data: png, truncated: false, contentType: "image/png" };
    const r = await prepareImage("https://fixturetoys.com/img/big.png", new Budget());
    expect(r.error).toBeUndefined();
    expect(r.data?.startsWith("data:image/jpeg;base64,")).toBe(true);
    const meta = await sharp(Buffer.from((r.data as string).split(",")[1] as string, "base64")).metadata();
    expect(meta.format).toBe("jpeg");
    expect(Math.max(meta.width ?? 0, meta.height ?? 0)).toBe(768);
  });

  it("never sends a cut-off image (the cause of image_parse_error on every Bugaboo call)", async () => {
    const png = await sharp({ create: { width: 50, height: 50, channels: 3, background: "#fff" } }).png().toBuffer();
    fetched.next = { ok: true, status: 200, data: png, truncated: true, contentType: "image/png" };
    expect((await prepareImage("https://fixturetoys.com/img/huge.png", new Budget())).error).toMatch(/larger than/);
    fetched.next = { ok: true, status: 200, data: Buffer.from("not an image"), truncated: false, contentType: "image/png" };
    expect((await prepareImage("https://fixturetoys.com/img/broken.png", new Budget())).error).toBe("image could not be decoded");
    fetched.next = { ok: false, status: 403, truncated: false, contentType: "" };
    expect((await prepareImage("https://fixturetoys.com/img/blocked.png", new Budget())).error).toBe("image not readable (HTTP 403)");
  });
});
