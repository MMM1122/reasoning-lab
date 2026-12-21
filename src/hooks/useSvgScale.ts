"use client";
import { useEffect, useRef, useState } from "react";

/**
 * How many viewBox units one CSS pixel spans in a width-scaled SVG, kept current with a ResizeObserver. A chart drawn
 * in a fixed viewBox shrinks its text with the screen; with this scale it can keep its labels at a readable size on a
 * phone and thin them out to make room. Starts at 1 (server render and first paint) and settles after mount.
 */
export function useSvgScale(viewW: number) {
  const ref = useRef<SVGSVGElement>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const w = el.getBoundingClientRect().width;
      if (w > 0) setScale(viewW / w);
    };
    update();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [viewW]);
  return [ref, scale] as const;
}

/** A font size in viewBox units: the design size, or larger when needed to render at least `px` CSS pixels. */
export const minFont = (base: number, px: number, scale: number) =>
  Math.max(base, Math.round(px * scale * 10) / 10);

/**
 * Which tick labels to draw so neighbouring labels never overlap: every `stride`-th tick, where a label of `chars`
 * characters at font size `font` (both in viewBox units) needs about 0.62 em per character plus a small gap.
 */
export function tickStride(
  tickGap: number,
  font: number,
  chars: number,
): number {
  const need = font * (0.62 * chars + 0.8);
  return Math.max(1, Math.ceil(need / Math.max(tickGap, 1e-9)));
}
