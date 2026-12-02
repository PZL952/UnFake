import { ImageResponse } from "next/og";

export const alt = "Unfake – Protect what's real";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Social preview card: wordmark, slogan and one line on what Unfake does. No claims or numbers. */
export default function OpengraphImage() {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 96, background: "#0c0d0c", color: "white" }}>
      <div style={{ display: "flex", fontSize: 64, fontWeight: 700, letterSpacing: -2 }}>
        unfake<span style={{ color: "#7ee2aa" }}>.</span>
      </div>
      <div style={{ display: "flex", marginTop: 48, fontSize: 88, fontWeight: 700, letterSpacing: -3 }}>
        Protect what&apos;s real<span style={{ color: "#7ee2aa" }}>.</span>
      </div>
      <div style={{ display: "flex", marginTop: 28, fontSize: 36, color: "rgba(255,255,255,0.65)" }}>
        Nep-webshops verkopen jouw merk. Wij halen ze offline.
      </div>
    </div>,
    size,
  );
}
