"use client";
import { useState } from "react";

/**
 * Side-by-side photo comparison: one frame, the official photo on the left of the handle and the suspect photo
 * on the right. A range input drives it (keyboard and touch work natively); "zoom" doubles the scale around the
 * pointer. Images are server-re-encoded data URIs, never remote URLs from the suspect site.
 */
export function CompareSlider({ left, right, leftLabel, rightLabel, zoomLabel }: { left: string; right: string; leftLabel: string; rightLabel: string; zoomLabel: string }) {
  const [pos, setPos] = useState(50);
  const [zoom, setZoom] = useState(false);
  const [origin, setOrigin] = useState("50% 50%");
  const style = { transform: zoom ? "scale(2)" : undefined, transformOrigin: origin, transition: "transform .2s cubic-bezier(.2,.7,.2,1)" };
  return (
    <div>
      <div
        className="cmp aspect-[4/3] w-full"
        style={{ "--pos": `${pos}%` } as React.CSSProperties}
        onPointerMove={(e) => {
          if (!zoom) return;
          const r = e.currentTarget.getBoundingClientRect();
          setOrigin(`${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`);
        }}
      >
        {/* biome-ignore lint/performance/noImgElement: re-encoded data URI */}
        <img src={right} alt={rightLabel} style={style} draggable={false} />
        <div className="cmp-top">
          {/* biome-ignore lint/performance/noImgElement: re-encoded data URI */}
          <img src={left} alt={leftLabel} style={style} draggable={false} />
        </div>
        <div className="cmp-handle" />
        <span className="absolute top-2 left-2 rounded-md bg-white/90 px-1.5 py-0.5 text-[11px] font-[560] ring-1 ring-line">{leftLabel}</span>
        <span className="absolute top-2 right-2 rounded-md bg-white/90 px-1.5 py-0.5 text-[11px] font-[560] ring-1 ring-line">{rightLabel}</span>
      </div>
      <div className="mt-2 flex items-center gap-3">
        <input type="range" min={0} max={100} value={pos} onChange={(e) => setPos(Number(e.target.value))} aria-label={`${leftLabel} / ${rightLabel}`} className="flex-1 accent-ink" />
        <button type="button" onClick={() => setZoom((z) => !z)} aria-pressed={zoom} className="rounded-lg px-2.5 py-1 text-[12px] font-[540] ring-1 ring-line-strong hover:bg-canvas aria-pressed:bg-ink aria-pressed:text-white">
          {zoomLabel} {zoom ? "2×" : "1×"}
        </button>
      </div>
    </div>
  );
}
