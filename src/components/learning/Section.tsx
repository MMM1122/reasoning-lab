"use client";
import { useT } from "@/hooks/useT";

export const SECTION_META: Record<string, { letter: string; en: string; zh: string }> = {
  motivation: { letter: "A", en: "Motivation", zh: "动机 (Motivation)" },
  representation: { letter: "B", en: "Representation", zh: "表示 (Representation)" },
  math: { letter: "C", en: "Mathematical Foundations", zh: "数学基础 (Mathematical Foundations)" },
  experiment: { letter: "D", en: "Interactive Experiment", zh: "交互实验 (Interactive Experiment)" },
  explorer: { letter: "E", en: "Algorithm Explorer", zh: "算法探索器 (Algorithm Explorer)" },
  predict: { letter: "F", en: "Predict Before Running", zh: "先预测再运行 (Predict)" },
  failure: { letter: "G", en: "Failure Analysis", zh: "失效分析 (Failure Analysis)" },
  practice: { letter: "H", en: "Practice", zh: "练习 (Practice)" },
  research: { letter: "I", en: "Research Extension", zh: "研究延伸 (Research Extension)" },
};

export function Section({ id, children, title }: { id: keyof typeof SECTION_META | string; children: React.ReactNode; title?: string }) {
  const { tb } = useT();
  const meta = SECTION_META[id];
  return (
    <section id={id} className="scroll-mt-16 border-t border-line pt-6 pb-8">
      <h2 className="mb-3 flex items-baseline gap-3">
        {meta && <span className="font-mono text-xs text-accent-2">{meta.letter}</span>}
        <span className="font-serif text-2xl text-fg">{title ?? (meta ? tb(meta) : id)}</span>
      </h2>
      <div className="prose-lab max-w-none text-[15px] text-fg/90">{children}</div>
    </section>
  );
}

export function SectionNav({ ids }: { ids: string[] }) {
  const { tb } = useT();
  return (
    <nav className="my-4 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-muted">
      {ids.map((id) => (
        <a key={id} href={`#${id}`} className="hover:text-accent">
          {SECTION_META[id]?.letter}. {SECTION_META[id] ? tb(SECTION_META[id]) : id}
        </a>
      ))}
    </nav>
  );
}

export function RepresentationTable({ rows }: { rows: { k: string; v: React.ReactNode }[] }) {
  return (
    <table className="my-3 w-full border border-line text-sm">
      <tbody>
        {rows.map((r) => (
          <tr key={r.k} className="border-t border-line">
            <th className="w-36 bg-surface px-3 py-2 text-left align-top font-mono text-xs font-normal uppercase tracking-wider text-accent-2">{r.k}</th>
            <td className="px-3 py-2 align-top">{r.v}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

type Kind = "established" | "derived" | "example" | "speculative" | "warning" | "note";
const KIND: Record<Kind, { en: string; zh: string; cls: string }> = {
  established: { en: "Established textbook knowledge", zh: "已确立的教科书知识", cls: "border-accent" },
  derived: { en: "Derived from established knowledge", zh: "由已知结论推导", cls: "border-accent-2" },
  example: { en: "Educational example", zh: "教学示例", cls: "border-frontier" },
  speculative: { en: "Speculative research extension", zh: "推测性研究延伸", cls: "border-warn" },
  warning: { en: "Common misconception", zh: "常见误解", cls: "border-err" },
  note: { en: "Note", zh: "说明", cls: "border-warn" },
};

/** Epistemic status label: every claim block says what kind of knowledge it is. */
export function Callout({ kind, children, title }: { kind: Kind; children: React.ReactNode; title?: string }) {
  const { tb } = useT();
  return (
    <div className={`my-3 border-l-2 ${KIND[kind].cls} bg-surface/60 px-4 py-2`}>
      <div className="font-mono text-[10px] uppercase tracking-widest text-muted">
        {tb(KIND[kind])}
        {title ? ` · ${title}` : ""}
      </div>
      <div className="text-[14.5px]">{children}</div>
    </div>
  );
}

export function ModuleHeader({ kicker, title, subtitle }: { kicker: string; title: string; subtitle: string }) {
  return (
    <header className="mb-2 max-w-4xl">
      <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-accent-2">{kicker}</div>
      <h1 className="mt-1 font-serif text-4xl leading-tight text-fg">{title}</h1>
      <p className="mt-2 text-[15px] text-muted">{subtitle}</p>
    </header>
  );
}

export function FailureList({ items }: { items: { q: string; a: React.ReactNode }[] }) {
  return (
    <dl className="my-2 space-y-3">
      {items.map((it) => (
        <div key={it.q} className="border border-line bg-surface/50 px-4 py-2">
          <dt className="font-medium text-accent">{it.q}</dt>
          <dd className="mt-1 text-[14.5px]">{it.a}</dd>
        </div>
      ))}
    </dl>
  );
}
