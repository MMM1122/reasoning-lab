"use client";
import { useT } from "@/hooks/useT";
import { explainIn } from "@/lib/i18n/explain";
export function Metric({ label, value, tone }: { label: string; value: React.ReactNode; tone?: "accent" | "warn" | "err" }) {
  const c = tone === "warn" ? "text-warn" : tone === "err" ? "text-err" : tone === "accent" ? "text-accent" : "text-fg";
  return (
    <div className="min-w-[5.5rem] border border-line bg-surface px-2.5 py-1.5">
      <div className="font-mono text-[10px] uppercase tracking-wider text-muted">{label}</div>
      <div className={`font-mono text-sm ${c}`}>{value}</div>
    </div>
  );
}

export function Panel({ title, children, className = "" }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`border border-line bg-surface ${className}`}>
      <div className="border-b border-line px-3 py-1 font-mono text-[10px] uppercase tracking-widest text-muted">{title}</div>
      <div className="p-3 text-sm">{children}</div>
    </div>
  );
}

export function Explanation({ text }: { text: string }) {
  const { lang } = useT();
  return <div className="border-l-2 border-[var(--current)] bg-surface px-3 py-2 font-mono text-[12.5px] leading-relaxed text-fg">{explainIn(lang, text)}</div>;
}

export function Slider({ label, value, min, max, step = 1, onChange, format }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; format?: (v: number) => string }) {
  return (
    <label className="flex flex-col gap-0.5 text-xs">
      <span className="flex justify-between font-mono text-muted">
        <span>{label}</span>
        <span className="text-fg">{format ? format(value) : value}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} />
    </label>
  );
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 font-mono text-xs text-fg/90">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="accent-[var(--accent)]" />
      {label}
    </label>
  );
}
