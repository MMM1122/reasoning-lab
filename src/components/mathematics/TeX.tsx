"use client";
import katex from "katex";
import { useMemo } from "react";

/** Render a LaTeX string with KaTeX. `block` for display mode. */
export function TeX({ children, block = false, className = "" }: { children: string; block?: boolean; className?: string }) {
  const html = useMemo(() => katex.renderToString(children, { displayMode: block, throwOnError: false, strict: "ignore" }), [children, block]);
  return block ? (
    <div className={`my-3 overflow-x-auto py-1 ${className}`} tabIndex={0} dangerouslySetInnerHTML={{ __html: html }} />
  ) : (
    <span className={className} dangerouslySetInnerHTML={{ __html: html }} />
  );
}
