"use client";
export function Pseudocode({ lines, active, title }: { lines: string[]; active?: number; title?: string }) {
  return (
    <div className="border border-line bg-surface">
      {title && <div className="border-b border-line px-3 py-1 font-mono text-[10px] uppercase tracking-widest text-muted">{title}</div>}
      <pre className="overflow-x-auto py-2 font-mono text-[12px] leading-[1.65]" tabIndex={0} aria-label={title ? `Pseudocode: ${title}` : "Pseudocode"}>
        {lines.map((l, i) => (
          <div key={i} className={`flex px-3 ${i === active ? "bg-[var(--current)]/20 text-fg" : "text-fg/80"}`} aria-current={i === active ? "step" : undefined}>
            <span className="mr-3 w-5 shrink-0 select-none text-right text-muted">{i + 1}</span>
            <span className="whitespace-pre">{l}</span>
          </div>
        ))}
      </pre>
    </div>
  );
}
