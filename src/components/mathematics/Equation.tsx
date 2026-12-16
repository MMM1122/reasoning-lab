"use client";
import { TeX } from "./TeX";
import { useT } from "@/hooks/useT";

export interface SymbolDef {
  symbol: string; // LaTeX
  meaning: string;
}

/** An equation with its symbol table: the lab never shows a formula without defining every symbol. */
export function Equation({ tex, symbols, caption }: { tex: string; symbols?: SymbolDef[]; caption?: string }) {
  const { t } = useT();
  return (
    <figure className="my-4 border border-line bg-surface/60 px-4 py-3">
      <TeX block>{tex}</TeX>
      {caption && <figcaption className="mb-2 text-center text-xs text-muted">{caption}</figcaption>}
      {symbols && symbols.length > 0 && (
        <table className="mt-2 w-full text-sm">
          <caption className="sr-only">{t("Symbol definitions", "符号定义")}</caption>
          <tbody>
            {symbols.map((s) => (
              <tr key={s.symbol} className="border-t border-line/60">
                <td className="w-28 py-1.5 pr-3 align-top text-accent">
                  <TeX>{s.symbol}</TeX>
                </td>
                <td className="py-1.5 align-top text-fg/90">{s.meaning}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </figure>
  );
}
