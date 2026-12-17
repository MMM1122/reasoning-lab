"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { relaxedPlanningGraph, type PlanningProblem } from "@/lib/algorithms/planning";
import { graphPlan, pairKey } from "@/lib/algorithms/graphplan";
import { Metric, Panel } from "@/components/simulation/StatePanel";
import { buttonClass, btnActive } from "@/components/simulation/Controls";

export function GraphPlanPanel({ problem }: { problem: PlanningProblem }) {
  const { t } = useT();
  const res = useMemo(() => graphPlan(problem), [problem]);
  const hmax = useMemo(() => relaxedPlanningGraph(problem, problem.init).hMax, [problem]);
  const [k, setK] = useState<number | null>(null);
  const layer = Math.min(k ?? res.goalLevel ?? res.levels.length - 1, res.levels.length - 1);
  const lv = res.levels[layer];
  const goals = problem.goal;
  const facts = new Set(lv.facts);
  const missing = goals.filter((g) => !facts.has(g));
  const goalMutex: [string, string][] = [];
  for (let i = 0; i < goals.length; i++) for (let j = i + 1; j < goals.length; j++) if (lv.factMutex.has(pairKey(goals[i], goals[j]))) goalMutex.push([goals[i], goals[j]]);
  const involving = [...lv.factMutex].map((p) => p.split("|") as [string, string]).filter(([a, b]) => goals.includes(a) || goals.includes(b));
  const real = lv.actions.filter((a) => !a.noop);

  return (
    <Panel title={t("GraphPlan · planning graph with mutexes and backward plan extraction", "GraphPlan · 带互斥关系的规划图与反向规划提取")}>
      <p className="mb-2 max-w-3xl text-[13px] text-muted">
        {t("The relaxed planning graph above ignores delete lists entirely. GraphPlan keeps the same layers but also records mutual exclusions: pairs of actions that cannot happen together and pairs of facts that cannot both be true at that layer. Goals must appear pairwise non-mutex before a plan can be extracted, so the first such layer is a tighter lower bound than h_max.", "上面的松弛规划图完全忽略删除表。GraphPlan 保留同样的层，但还记录互斥关系 (mutex)：不能同时发生的动作对，以及在该层不能同时为真的事实对。只有当目标两两不互斥地出现后才能提取规划，因此第一个这样的层比 h_max 是更紧的下界。")}
      </p>
      <div className="mb-2 flex flex-wrap gap-2">
        <Metric label="h_max" value={Number.isFinite(hmax) ? hmax : "∞"} />
        <Metric label={t("mutex-free goal layer", "目标无互斥层")} value={res.goalLevel ?? "—"} tone="accent" />
        <Metric label={t("parallel steps", "并行步数")} value={res.plan ? res.plan.length : "—"} tone={res.plan ? "accent" : "err"} />
        <Metric label={t("actions", "动作数")} value={res.plan ? res.plan.flat().length : "—"} />
        <Metric label={t("extraction calls", "提取调用")} value={res.extractionCalls} />
        <Metric label={t("memoised nogoods", "记忆的失败目标集")} value={res.nogoods} />
      </div>

      <div className="mb-2 flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-muted">
        <span>{t("layer", "层")}</span>
        {res.levels.map((_, i) => (
          <button key={i} className={i === layer ? btnActive : buttonClass} onClick={() => setK(i)} aria-label={t(`Show layer ${i}`, `显示第 ${i} 层`)}>
            P{i}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="space-y-2 text-[13px]">
          <div className="font-mono text-[11px] uppercase tracking-wider text-muted">{t(`Fact layer P${layer}: ${lv.facts.length} facts, ${lv.factMutex.size} mutex pairs`, `事实层 P${layer}：${lv.facts.length} 个事实，${lv.factMutex.size} 对互斥`)}</div>
          <ul className="flex list-none flex-wrap gap-1 pl-0 font-mono text-[11.5px]">
            {lv.facts.map((f) => (
              <li key={f} className={`border px-1.5 py-0.5 ${goals.includes(f) ? "border-solution text-solution" : "border-line"}`}>
                {f}
              </li>
            ))}
          </ul>
          <p className={missing.length || goalMutex.length ? "text-warn" : "text-solution"} role="status">
            {missing.length
              ? t(`Not every goal is here yet: missing ${missing.join(", ")}.`, `目标尚未全部出现：缺少 ${missing.join("、")}。`)
              : goalMutex.length
                ? t(`Every goal is present, but ${goalMutex.map(([a, b]) => `${a} and ${b}`).join("; ")} are mutex: no plan of ${layer} parallel steps can make them true together.`, `所有目标都已出现，但 ${goalMutex.map(([a, b]) => `${a} 与 ${b}`).join("；")} 互斥：没有 ${layer} 个并行步的规划能让它们同时为真。`)
                : t(`Every goal is present and no two goals are mutex, so extraction is attempted at this layer.`, `所有目标都已出现且两两不互斥，因此在这一层尝试提取规划。`)}
          </p>
          {involving.length > 0 && (
            <details className="border border-line">
              <summary className="cursor-pointer px-2 py-1 font-mono text-[11px] text-muted">{t(`Mutex pairs involving a goal (${involving.length})`, `涉及目标的互斥对（${involving.length}）`)}</summary>
              <ul className="max-h-40 list-none overflow-auto px-2 py-1 pl-2 font-mono text-[11px]" tabIndex={0} aria-label={t("Mutex pairs involving a goal", "涉及目标的互斥对")}>
                {involving.map(([a, b]) => (
                  <li key={`${a}|${b}`}>
                    {a} ⊥ {b}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {layer < res.levels.length - 1 && (
            <p className="font-mono text-[11px] text-muted">{t(`Action layer A${layer}: ${real.length} actions + ${lv.actions.length - real.length} no-ops, ${lv.actionMutex.size} mutex pairs.`, `动作层 A${layer}：${real.length} 个动作 + ${lv.actions.length - real.length} 个保持动作 (no-op)，${lv.actionMutex.size} 对互斥。`)}</p>
          )}
        </div>
        <div className="space-y-2 text-[13px]">
          <div className="font-mono text-[11px] uppercase tracking-wider text-muted">{t("Extracted plan (actions in one step can run in any order)", "提取的规划（同一步内的动作可按任意顺序执行）")}</div>
          {res.plan ? (
            <ol className="list-none space-y-1 pl-0 font-mono text-[12px]">
              {res.plan.map((step, i) => (
                <li key={i} className="flex flex-wrap items-center gap-1.5">
                  <span className="w-12 text-muted">{t(`step ${i + 1}`, `第 ${i + 1} 步`)}</span>
                  {step.map((a) => (
                    <span key={a.name} className="border border-accent px-1.5 py-0.5 text-accent">
                      {a.name}
                    </span>
                  ))}
                </li>
              ))}
            </ol>
          ) : (
            <p className="font-mono text-xs text-err">{res.leveledOff ? t("No plan: the graph levelled off and further extraction attempts could not learn anything new.", "无规划：规划图已稳定 (levelled off)，继续提取也学不到新东西。") : t("No plan within the layer limit.", "在层数上限内没有规划。")}</p>
          )}
          <ul className="list-none space-y-0.5 pl-0 font-mono text-[11px] text-muted">
            {res.attempts.map((a) => (
              <li key={a.level} className={a.success ? "text-solution" : "text-warn"}>
                {a.success ? t(`Extraction at layer ${a.level} succeeded.`, `第 ${a.level} 层提取成功。`) : t(`Extraction at layer ${a.level} failed: the goal set was recorded as a nogood and the graph was extended by one layer.`, `第 ${a.level} 层提取失败：该目标集被记为 nogood，规划图再扩展一层。`)}
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted">{t("Extraction works backwards: at each layer it picks pairwise non-mutex actions (preferring no-ops) that achieve the current goals, and their preconditions become the goals one layer down. Mutexes are necessary conditions, not sufficient ones: goals that are non-mutex can still fail to be extracted, as Package Delivery shows.", "提取从后往前进行：在每一层选择两两不互斥、能达成当前目标的动作（优先保持动作），它们的前提条件成为下一层的目标。互斥是必要条件而非充分条件：即使目标互不互斥，提取仍可能失败，正如包裹递送所示。")}</p>
        </div>
      </div>
    </Panel>
  );
}
