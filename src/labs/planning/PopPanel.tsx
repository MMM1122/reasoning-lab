"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { plan, type PlanningProblem } from "@/lib/algorithms/planning";
import { partialOrderPlan, successors, FINISH, START, type CausalLink, type PartialPlan, type Refinement } from "@/lib/algorithms/pop";
import { Metric, Panel } from "@/components/simulation/StatePanel";
import { buttonClass } from "@/components/simulation/Controls";

const W = 150,
  H = 30,
  GX = 110,
  GY = 26;

/** Layer = longest chain of orderings from START; edges drawn are the transitive reduction of the orderings. */
function layout(p: PartialPlan) {
  const n = p.steps.length;
  const after = successors(n, p.orderings);
  const layer = Array(n).fill(0);
  // longest path via repeated relaxation (n is small)
  for (let it = 0; it < n; it++) for (const [a, b] of p.orderings) layer[b] = Math.max(layer[b], layer[a] + 1);
  const maxL = Math.max(...layer);
  layer[FINISH] = maxL;
  const cols: number[][] = Array.from({ length: maxL + 1 }, () => []);
  layer.forEach((l, s) => cols[l].push(s));
  const pos: { x: number; y: number }[] = [];
  const tallest = Math.max(...cols.map((c) => c.length));
  cols.forEach((c, l) => c.forEach((s, i) => (pos[s] = { x: l * (W + GX), y: ((tallest - c.length) / 2 + i) * (H + GY) })));
  const edges: [number, number][] = [];
  for (let a = 0; a < n; a++)
    for (const b of after[a]) {
      const redundant = [...after[a]].some((c) => c !== b && after[c].has(b));
      if (!redundant) edges.push([a, b]);
    }
  return { pos, edges, width: (maxL + 1) * (W + GX) - GX, height: tallest * (H + GY) - GY };
}

export function PopPanel({ problem }: { problem: PlanningProblem }) {
  const { t } = useT();
  const res = useMemo(() => partialOrderPlan(problem), [problem]);
  const bfs = useMemo(() => plan(problem, "bfs"), [problem]);
  const [sel, setSel] = useState<number | null>(null);
  const p = res.plan;
  const lay = useMemo(() => (p ? layout(p) : null), [p]);
  const name = (s: number) => (p ? (s === START ? "START" : s === FINISH ? "FINISH" : p.steps[s].name) : "");
  const r: Refinement | null = p && sel !== null ? p.history[sel] : null;
  const hiSteps = new Set<number>(r ? (r.kind === "reuse" || r.kind === "new-step" ? [r.producer, r.consumer] : [r.threat, r.link.from, r.link.to]) : []);
  const sameLink = (l: CausalLink) => !!r && (r.kind === "reuse" || r.kind === "new-step" ? l.from === r.producer && l.to === r.consumer && l.cond === r.cond : l.from === r.link.from && l.to === r.link.to && l.cond === r.link.cond);
  const describe = (h: Refinement) => {
    switch (h.kind) {
      case "new-step":
        return t(`Open condition ${h.cond} of ${name(h.consumer)}: add a new step ${name(h.producer)} and a causal link.`, `${name(h.consumer)} 的开放条件 ${h.cond}：加入新步骤 ${name(h.producer)} 和一条因果链接。`);
      case "reuse":
        return t(`Open condition ${h.cond} of ${name(h.consumer)}: reuse ${name(h.producer)}, which already adds it.`, `${name(h.consumer)} 的开放条件 ${h.cond}：复用已能添加它的 ${name(h.producer)}。`);
      case "demote":
        return t(`Threat: ${name(h.threat)} deletes ${h.link.cond}, needed from ${name(h.link.from)} to ${name(h.link.to)}. Demote: ${name(h.threat)} ≺ ${name(h.link.from)}.`, `威胁：${name(h.threat)} 删除 ${h.link.cond}，而它需要从 ${name(h.link.from)} 保持到 ${name(h.link.to)}。降级 (demotion)：${name(h.threat)} ≺ ${name(h.link.from)}。`);
      case "promote":
        return t(`Threat: ${name(h.threat)} deletes ${h.link.cond}, needed from ${name(h.link.from)} to ${name(h.link.to)}. Promote: ${name(h.link.to)} ≺ ${name(h.threat)}.`, `威胁：${name(h.threat)} 删除 ${h.link.cond}，而它需要从 ${name(h.link.from)} 保持到 ${name(h.link.to)}。升级 (promotion)：${name(h.link.to)} ≺ ${name(h.threat)}。`);
    }
  };

  return (
    <Panel title={t("Contrast · partial-order planning (plan-space search)", "对照 · 偏序规划（规划空间搜索）")}>
      <p className="mb-2 max-w-3xl text-[13px] text-muted">
        {t("State-space planners search over world states and commit to a total order of actions from the start. A partial-order planner searches over partial plans instead: it adds steps, causal links and ordering constraints only when a flaw forces it to, and leaves independent actions unordered (least commitment).", "状态空间规划器在世界状态上搜索，从一开始就确定动作的全序。偏序规划器则在部分规划上搜索：只有当某个缺陷 (flaw) 迫使它时才加入步骤、因果链接和顺序约束，并让相互独立的动作保持无序（最少承诺）。")}
      </p>
      {!p ? (
        <p className="font-mono text-xs text-err">{res.truncated ? t(`Gave up after ${res.explored} partial plans (search limit).`, `探索 ${res.explored} 个部分规划后放弃（搜索上限）。`) : t(`No partial plan exists: every refinement was tried (${res.explored} partial plans).`, `不存在部分规划：所有细化都已尝试（${res.explored} 个部分规划）。`)}</p>
      ) : (
        <>
          <div className="mb-2 flex flex-wrap gap-2">
            <Metric label={t("steps", "步骤")} value={p.steps.length - 2} tone="accent" />
            <Metric label={t("partial plans explored", "探索的部分规划")} value={res.explored} />
            <Metric label={t("causal links", "因果链接")} value={p.links.length} />
            <Metric label={t("valid total orders", "合法全序")} value={res.linearizations} />
            <Metric label={t("BFS states expanded", "BFS 扩展状态")} value={bfs.expanded} />
          </div>
          {lay && (
            <div className="overflow-x-auto border border-line bg-bg/40 p-2" tabIndex={0} role="group" aria-label={t("Partial-order plan graph", "偏序规划图")}>
              <svg width={lay.width + 20} height={lay.height + 20} viewBox={`-10 -10 ${lay.width + 20} ${lay.height + 20}`} className="block">
                <defs>
                  <marker id="pop-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M0,0 L10,5 L0,10 z" fill="var(--muted)" />
                  </marker>
                </defs>
                {lay.edges.map(([a, b]) => {
                  const A = lay.pos[a],
                    B = lay.pos[b];
                  const linked = p.links.filter((l) => l.from === a && l.to === b);
                  const hi = linked.some(sameLink);
                  return (
                    <g key={`${a}-${b}`}>
                      <line x1={A.x + W} y1={A.y + H / 2} x2={B.x} y2={B.y + H / 2} stroke={hi ? "var(--current)" : linked.length ? "var(--accent)" : "var(--muted)"} strokeWidth={hi ? 2.2 : linked.length ? 1.4 : 1} strokeDasharray={linked.length ? undefined : "3 3"} markerEnd="url(#pop-arrow)" />
                      {linked.map((l, i) => (
                        <text key={l.cond} x={(A.x + W + B.x) / 2} y={(A.y + B.y) / 2 + H / 2 - 5 - (linked.length - 1 - i) * 10} textAnchor="middle" fontSize="8.5" fill={sameLink(l) ? "var(--current)" : "var(--accent)"} fontFamily="var(--font-mono)">
                          {l.cond}
                        </text>
                      ))}
                    </g>
                  );
                })}
                {p.steps.map((_, s) => {
                  const P = lay.pos[s];
                  const hi = hiSteps.has(s);
                  const special = s === START || s === FINISH;
                  return (
                    <g key={s}>
                      <rect x={P.x} y={P.y} width={W} height={H} rx={2} fill="var(--surface)" stroke={hi ? "var(--current)" : special ? "var(--muted)" : "var(--accent)"} strokeWidth={hi ? 2 : 1} />
                      <text x={P.x + W / 2} y={P.y + H / 2 + 4} textAnchor="middle" fontSize="10.5" fill="var(--text)" fontFamily="var(--font-mono)">
                        {name(s)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
          <p className="mt-1 font-mono text-[10.5px] text-muted">{t("Arrows show the ordering constraints (only the transitive reduction is drawn). A solid green arrow also carries a causal link, labelled with the condition it protects; a dashed arrow is an ordering with no link between those two steps. Links that span several steps are listed below.", "箭头表示顺序约束（只画出传递约简）。绿色实线箭头同时承载一条因果链接，并标注其保护的条件；虚线箭头表示这两步之间只有顺序、没有链接。跨越多个步骤的链接列在下方。")}</p>
          <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div>
              <div className="mb-1 font-mono text-[11px] uppercase tracking-wider text-muted">{t("Refinements on the solution path (select one to highlight)", "解路径上的细化（选择一项以高亮）")}</div>
              <ol className="max-h-72 list-none space-y-1 overflow-auto pl-0 text-[12.5px]" tabIndex={0} aria-label={t("Refinement history", "细化历史")}>
                {p.history.map((h, i) => (
                  <li key={i}>
                    <button onClick={() => setSel(sel === i ? null : i)} aria-pressed={sel === i} className={`w-full border px-2 py-1 text-left ${sel === i ? "border-[var(--current)] text-fg" : "border-line"} ${h.kind === "demote" || h.kind === "promote" ? "text-warn" : ""}`}>
                      <span className="font-mono text-[10.5px] text-muted">{i + 1}.</span> {describe(h)}
                    </button>
                  </li>
                ))}
              </ol>
            </div>
            <div className="space-y-2 text-[13px]">
              <div className="font-mono text-[11px] uppercase tracking-wider text-muted">{t("Causal links", "因果链接")}</div>
              <ul className="flex list-none flex-wrap gap-1 pl-0 font-mono text-[11px]" aria-label={t("Causal links", "因果链接")}>
                {p.links.map((l, i) => (
                  <li key={i} className={`border px-1.5 py-0.5 ${sameLink(l) ? "border-[var(--current)] text-fg" : "border-line text-muted"}`}>
                    {name(l.from)} —{l.cond}→ {name(l.to)}
                  </li>
                ))}
              </ul>
              <div className="font-mono text-[11px] uppercase tracking-wider text-muted">{t("One linearization", "一种线性化")}</div>
              <ol className="list-decimal pl-5 font-mono text-[12px]">
                {res.linearization!.map((a, i) => (
                  <li key={i}>{a.name}</li>
                ))}
              </ol>
              <p>
                {res.linearizations > 1
                  ? t(`The partial plan allows ${res.linearizations} different total orders, and every one of them is a valid plan. A state-space planner would have had to pick one of them during search.`, `该部分规划允许 ${res.linearizations} 种不同的全序，每一种都是合法规划。状态空间规划器在搜索时就必须从中选定一种。`)
                  : t("Here the causal links and threat resolutions force a single total order: the steps interact too much to leave any pair unordered.", "这里因果链接与威胁消解迫使唯一的全序：步骤之间相互作用太强，没有任何一对可以保持无序。")}{" "}
                {res.linearization!.length === bfs.plan?.length
                  ? t(`It has ${res.linearization!.length} steps, the same as the shortest plan BFS finds.`, `它有 ${res.linearization!.length} 步，与 BFS 找到的最短规划相同。`)
                  : bfs.plan
                    ? t(`It has ${res.linearization!.length} steps; BFS finds ${bfs.plan.length}. POP's best-first order is not guaranteed to give shortest plans.`, `它有 ${res.linearization!.length} 步；BFS 找到 ${bfs.plan.length} 步。POP 的最佳优先顺序不保证得到最短规划。`)
                    : null}
              </p>
              <p className="text-xs text-muted">
                {t("“Partial plans explored” and “states expanded” count different things, so compare them with care: one plan-space node can cost far more to check (threat detection) than one state expansion.", "“探索的部分规划”和“扩展的状态”计量的是不同对象，比较时要小心：检查一个规划空间节点（威胁检测）可能比扩展一个状态昂贵得多。")}
              </p>
              {p.history.some((h) => h.kind === "demote" || h.kind === "promote") && (
                <button className={buttonClass} onClick={() => setSel(p.history.findIndex((h) => h.kind === "demote" || h.kind === "promote"))}>
                  {t("Show the first threat resolution", "显示第一次威胁消解")}
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </Panel>
  );
}
