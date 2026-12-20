import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

/** Visible text and accessible names (aria-label, placeholder, title) of rendered markup. */
export function visible(el: ReactElement): string {
  const html = renderToStaticMarkup(el);
  const attrs = [...html.matchAll(/(?:aria-label|placeholder|title)="([^"]*)"/g)].map((m) => m[1]);
  return `${html.replace(/<[^>]+>/g, " ")} ${attrs.join(" ")}`.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/\s+/g, " ");
}

/** English words left outside parentheses (Chinese text keeps English terms only as "中文 (English)"), minus allowed identifiers. */
export function leftovers(text: string, allowed: ReadonlySet<string>): string[] {
  // fingerprints are 8 hex digits, not words
  const outside = text
    .replace(/\b[0-9a-f]{8}\b/g, " ")
    .replace(/\([^()]*\)/g, " ")
    // a full-width parenthesis may hold the Chinese term with its English name, "（相位保存 phase saving）": keep only its Chinese
    .replace(/（[^（）]*）/g, (m) => m.replace(/[A-Za-z][A-Za-z -]*/g, " "));
  return [...new Set(outside.match(/[A-Za-z]{2,}/g) ?? [])].filter((w) => !allowed.has(w));
}
