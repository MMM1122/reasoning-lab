"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { CONCEPTS, DEPENDENCIES, RELATIONS, conceptById, dependencyLayers } from "@/data/knowledge";
import { buttonClass, btnActive } from "@/components/simulation/Controls";
import { Panel } from "@/components/simulation/StatePanel";
import { useProgress, moduleMastery, type MasteryLevel } from "@/store/progress";
import { ModuleHeader, Callout } from "@/components/learning/Section";
import { LearningPaths } from "@/components/learning/LearningPaths";

export const MASTERY_LABEL: Record<MasteryLevel, { en: string; zh: string }> = {
  none: { en: "Not started", zh: "未开始" },
  seen: { en: "Seen", zh: "已浏览 (Seen)" },
  understood: { en: "Understood (ran an experiment)", zh: "已理解 (Understood，完成实验)" },
  practiced: { en: "Practiced (answered questions)", zh: "已练习 (Practiced，答过题)" },
  mastered: { en: "Demonstrated mastery", zh: "已掌握 (Demonstrated mastery)" },
};
const LEVEL_OPACITY: Record<MasteryLevel, number> = { none: 0, seen: 0.15, understood: 0.3, practiced: 0.5, mastered: 0.8 };

export function useMastery() {
  const concepts = useProgress((s) => s.concepts);
  const questions = useProgress((s) => s.questions);
  return (moduleId: string): MasteryLevel => (moduleMastery(questions, moduleId).mastered ? "mastered" : (concepts[moduleId] ?? "none"));
}

const W = 920,
  NW = 168,
  NH = 34;

export function KnowledgeMapPage() {
  const { t, tb } = useT();
  const [view, setView] = useState<"dependency" | "conceptual">("dependency");
  const [sel, setSel] = useState<string>("search");
  const mastery = useMastery();

  const pos = useMemo(() => {
    const p: Record<string, { x: number; y: number }> = {};
    if (view === "dependency") {
      const L = dependencyLayers();
      const maxL = Math.max(...Object.values(L));
      const cols: Record<number, string[]> = {};
      CONCEPTS.forEach((c) => (cols[L[c.id]] ??= []).push(c.id));
      for (const [l, ids] of Object.entries(cols)) {
        ids.forEach((id, i) => {
          p[id] = { x: 20 + (Number(l) * (W - NW - 40)) / Math.max(1, maxL), y: 30 + i * 62 + (Number(l) % 2) * 20 };
        });
      }
    } else {
      const n = CONCEPTS.length;
      CONCEPTS.forEach((c, i) => {
        const a = (2 * Math.PI * i) / n - Math.PI / 2;
        p[c.id] = { x: W / 2 - NW / 2 + Math.cos(a) * 360, y: 250 + Math.sin(a) * 215 };
      });
    }
    return p;
  }, [view]);
  const H = view === "dependency" ? Math.max(...Object.values(pos).map((q) => q.y)) + NH + 30 : 520;

  const c = conceptById(sel)!;
  const prereqs = DEPENDENCIES.filter(([, to]) => to === sel).map(([f]) => f);
  const unlocks = DEPENDENCIES.filter(([f]) => f === sel).map(([, to]) => to);
  const related = RELATIONS.filter((r) => r.a === sel || r.b === sel);
  const edges = view === "dependency" ? DEPENDENCIES.map(([a, b2]) => ({ a, b: b2, kind: "dep" as const, label: null })) : [...RELATIONS.map((r) => ({ a: r.a, b: r.b, kind: "rel" as const, label: r.label })), ...DEPENDENCIES.map(([a, b2]) => ({ a, b: b2, kind: "dep" as const, label: null }))];
  const lvl = mastery(c.module);

  return (
    <article>
      <ModuleHeader kicker={t("IV · Research · Knowledge Map", "IV · 研究 · 知识图谱")} title={t("Knowledge Map", "知识图谱 (Knowledge Map)")} subtitle={t("How the ideas of the course depend on and illuminate each other. Click a concept.", "课程中的思想如何相互依赖、相互阐明。点击一个概念。")} />
      <div className="mb-3 flex flex-wrap gap-2">
        <button className={view === "dependency" ? btnActive : buttonClass} onClick={() => setView("dependency")}>
          {t("Dependency view (prerequisites)", "依赖视图（先修关系）")}
        </button>
        <button className={view === "conceptual" ? btnActive : buttonClass} onClick={() => setView("conceptual")}>
          {t("Conceptual relationship view", "概念关系视图")}
        </button>
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="overflow-x-auto border border-line bg-surface">
          <svg viewBox={`0 0 ${W} ${H}`} className="min-w-[640px] w-full" role="group" aria-label={t("Concept graph", "概念图")}>
            <defs>
              <marker id="km-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M0,0 L10,5 L0,10 z" fill="var(--muted)" />
              </marker>
            </defs>
            {edges.map((e, i) => {
              const A = pos[e.a],
                B = pos[e.b];
              if (!A || !B) return null;
              const hot = e.a === sel || e.b === sel;
              const x1 = A.x + NW / 2,
                y1 = A.y + NH / 2,
                x2 = B.x + NW / 2,
                y2 = B.y + NH / 2;
              if (e.kind === "dep" && view === "dependency") {
                const sx = A.x + NW,
                  ex = B.x;
                const mx = (sx + ex) / 2;
                return <path key={i} d={`M${sx},${y1} C${mx},${y1} ${mx},${y2} ${ex - 2},${y2}`} fill="none" stroke={hot ? "var(--accent)" : "var(--border)"} strokeWidth={hot ? 1.6 : 1} markerEnd="url(#km-arrow)" />;
              }
              return (
                <g key={i}>
                  <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={e.kind === "rel" ? (hot ? "var(--current)" : "var(--frontier)") : "var(--border)"} strokeOpacity={e.kind === "rel" ? (hot ? 0.9 : 0.45) : 0.35} strokeDasharray={e.kind === "rel" ? "4 3" : undefined} strokeWidth={hot ? 1.6 : 1} />
                  {e.label && hot && (
                    <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 4} textAnchor="middle" className="fill-current font-mono text-[10px]">
                      {tb(e.label)}
                    </text>
                  )}
                </g>
              );
            })}
            {CONCEPTS.map((cc) => {
              const p = pos[cc.id];
              const m = mastery(cc.module);
              const active = cc.id === sel;
              return (
                <g key={cc.id} transform={`translate(${p.x},${p.y})`} onClick={() => setSel(cc.id)} className="cursor-pointer" role="button" tabIndex={0} aria-label={tb(cc.title)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setSel(cc.id)}>
                  <rect width={NW} height={NH} fill="var(--accent)" fillOpacity={LEVEL_OPACITY[m]} stroke={active ? "var(--current)" : "var(--accent-2)"} strokeWidth={active ? 2 : 1} />
                  <rect width={NW} height={NH} fill="var(--bg)" fillOpacity={0.55 - LEVEL_OPACITY[m] * 0.5} pointerEvents="none" />
                  <text x={NW / 2} y={NH / 2 + 4} textAnchor="middle" className="fill-fg font-mono text-[11px]" pointerEvents="none">
                    {cc.title.en}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
        <Panel title={tb(c.title)}>
          <p className="text-[13px]">{tb(c.definition)}</p>
          <dl className="mt-3 space-y-2 text-[12.5px]">
            <div>
              <dt className="font-mono text-[11px] text-muted">{t("Prerequisites", "先修概念")}</dt>
              <dd className="flex flex-wrap gap-1">{prereqs.length ? prereqs.map((p) => <ConceptChip key={p} id={p} onClick={setSel} />) : <span className="text-muted">—</span>}</dd>
            </div>
            <div>
              <dt className="font-mono text-[11px] text-muted">{t("Leads to", "通向")}</dt>
              <dd className="flex flex-wrap gap-1">{unlocks.length ? unlocks.map((p) => <ConceptChip key={p} id={p} onClick={setSel} />) : <span className="text-muted">—</span>}</dd>
            </div>
            <div>
              <dt className="font-mono text-[11px] text-muted">{t("Related concepts", "相关概念")}</dt>
              <dd className="space-y-1">
                {related.length ? (
                  related.map((r) => {
                    const other = r.a === sel ? r.b : r.a;
                    return (
                      <div key={other}>
                        <ConceptChip id={other} onClick={setSel} /> <span className="text-muted">{tb(r.label)}</span>
                      </div>
                    );
                  })
                ) : (
                  <span className="text-muted">—</span>
                )}
              </dd>
            </div>
            <div>
              <dt className="font-mono text-[11px] text-muted">{t("Relevant experiments", "相关实验")}</dt>
              <dd>
                {c.experiments.map((e) => (
                  <Link key={e.href + e.label.en} href={e.href} className="block text-accent underline">
                    {tb(e.label)} →
                  </Link>
                ))}
              </dd>
            </div>
            <div>
              <dt className="font-mono text-[11px] text-muted">{t("Your learning progress", "你的学习进度")}</dt>
              <dd className={lvl === "none" ? "text-muted" : "text-accent"}>{tb(MASTERY_LABEL[lvl])}</dd>
            </div>
          </dl>
        </Panel>
      </div>
      <div className="mt-3 flex flex-wrap gap-4 font-mono text-[10px] text-muted">
        {(["none", "seen", "understood", "practiced", "mastered"] as MasteryLevel[]).map((m) => (
          <span key={m} className="flex items-center gap-1">
            <span className="inline-block h-3 w-5 border border-accent-2" style={{ background: `color-mix(in srgb, var(--accent) ${LEVEL_OPACITY[m] * 100}%, transparent)` }} />
            {tb(MASTERY_LABEL[m])}
          </span>
        ))}
        {view === "conceptual" && <span className="text-frontier">- - {t("conceptual relation (select a node to read the label)", "概念关系（选择节点查看说明）")}</span>}
      </div>
      <div className="mt-4">
        <Callout kind="derived">{t("The prerequisite structure is an educational design choice derived from the course topics, not an official UBC dependency list. Mastery levels come only from evidence: visiting (seen), running an experiment (understood), answering questions (practiced), and answering ≥ 3 questions correctly with ≥ 80% accuracy (demonstrated mastery). Time spent is never counted.", "先修结构是根据课程主题推导出的教学设计选择，而非 UBC 官方依赖列表。掌握程度只来自证据：浏览（已浏览）、运行实验（已理解）、答题（已练习）、以及答对 ≥ 3 题且准确率 ≥ 80%（已掌握）。从不计算花费的时间。")}</Callout>
      </div>
      <LearningPaths />
    </article>
  );
}

function ConceptChip({ id, onClick }: { id: string; onClick: (id: string) => void }) {
  const { tb } = useT();
  const c = conceptById(id);
  if (!c) return null;
  return (
    <button onClick={() => onClick(id)} className="border border-line px-1.5 py-0.5 font-mono text-[11px] hover:border-accent hover:text-accent">
      {tb(c.title)}
    </button>
  );
}
