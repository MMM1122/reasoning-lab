"use client";
import { useState } from "react";
import dynamic from "next/dynamic";
import { useT } from "@/hooks/useT";
import { useLab } from "@/hooks/useLab";
import { CANCELLED, usePlanJobs } from "@/hooks/usePlanJobs";
import type { AccuracyReport, HeuristicKey } from "@/lib/algorithms/heuristicAccuracy";
import type { SchemaConfig } from "@/lib/simulation/planJobs";
import { Metric } from "@/components/simulation/StatePanel";
import { buttonClass } from "@/components/simulation/Controls";

/** Without a worker, above this many ground actions the GraphPlan level is left out by default (it is quadratic). */
const LEVEL_LIMIT = 300;
const MAX_EXPANDED = 3000;

// Recharts is loaded only when a measurement is shown, keeping it out of the planning page's first load.
const AccuracyChart = dynamic(() => import("./AccuracyChart").then((m) => m.AccuracyChart), { ssr: false });

/**
 * Measures every relaxation heuristic against the true remaining cost h* along one optimal plan, in a worker.
 * The result can be saved to the notebook with one row per state.
 */
export function HeuristicAccuracyPanel({ cfg, domainName, groundActions }: { cfg: SchemaConfig; domainName: string; groundActions: number }) {
  const { t } = useT();
  const lab = useLab("planning");
  const jobs = usePlanJobs();
  const [withLevel, setWithLevel] = useState(groundActions <= LEVEL_LIMIT);
  const [res, setRes] = useState<{ report: AccuracyReport; ms: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const running = jobs.busy === "accuracy";

  const names: Record<HeuristicKey, string> = {
    hmax: "h_max",
    hlevel: t("GraphPlan level", "GraphPlan 层数"),
    hffFirst: t("h_FF · first found", "h_FF · 最先找到"),
    hffFF: t("h_FF · serves most", "h_FF · 服务最多"),
  };

  const measure = () => {
    setError(null);
    setSaved(false);
    jobs.run({ kind: "accuracy", cfg, withLevel, maxExpanded: MAX_EXPANDED }).then(
      (r) => r.kind === "accuracy" && setRes({ report: r.report, ms: r.ms }),
      (e: Error) => e.message !== CANCELLED && setError(e.message),
    );
  };

  const report = res?.report;
  const fmt = (x: number | null) => (x === null ? "—" : Number.isFinite(x) ? String(x) : "∞");

  const save = () => {
    if (!report?.plan) return;
    const summary = report.summary
      .map((s) => `${names[s.key]}: ${s.overestimates}/${s.states} overestimated (max +${s.maxOver}), ${s.exact} exact, mean |error| ${s.meanAbsError.toFixed(2)}`)
      .join("; ");
    lab.save(
      `Planning · heuristic accuracy · ${domainName}`,
      { ...cfg, experiment: "heuristic-accuracy", withLevel },
      t(`Along an optimal plan of ${report.plan.length} actions (A* with h_max). ${summary}.`, `沿一个 ${report.plan.length} 步的最优规划（h_max 的 A*）。${summary}。`),
      report.rows.map((r) => ({ step: r.step, action: r.action, remaining: r.remaining, hmax: r.hmax, hlevel: r.hlevel ?? "", hffFirst: r.hffFirst, hffFF: r.hffFF })),
    );
    setSaved(true);
  };

  const keys = report?.summary.map((s) => s.key) ?? [];

  return (
    <div className="mt-3 space-y-2 border-t border-line pt-3 text-[13px]" data-heuristic-accuracy>
      <div className="font-mono text-[11px] uppercase tracking-wider text-muted">{t("How accurate is each heuristic along an optimal plan?", "沿最优规划，每个启发式有多准确？")}</div>
      <p className="max-w-3xl text-xs text-muted">
        {t(
          "A* with h_max finds a shortest plan. Every suffix of a shortest plan is itself shortest from the state where it starts (otherwise the whole plan could be shortened), so the true remaining cost h* of the i-th state is just the number of actions left. Each heuristic is then evaluated at every state on the plan and compared with h*. An admissible heuristic never shows a value above h*.",
          "h_max 的 A* 找到一个最短规划。最短规划的每个后缀从其起始状态出发也是最短的（否则整个规划可以更短），所以第 i 个状态的真实剩余代价 h* 就是剩余的动作数。然后在规划上的每个状态计算每个启发式并与 h* 比较。可采纳的启发式永远不会给出高于 h* 的值。",
        )}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1 font-mono text-[11px] text-muted">
          <input type="checkbox" checked={withLevel} onChange={(e) => setWithLevel(e.target.checked)} />
          {t(`include the GraphPlan level (the slowest: ${groundActions} ground actions)`, `包含 GraphPlan 层数（最慢：${groundActions} 个基动作）`)}
        </label>
        <button className={buttonClass} onClick={measure} disabled={running}>
          {running ? t("Measuring…", "测量中…") : t("▶ Measure along an optimal plan", "▶ 沿最优规划测量")}
        </button>
        {running && (
          <button className={buttonClass} onClick={jobs.cancel}>
            {t("■ Stop measuring", "■ 停止测量")}
          </button>
        )}
        {report?.plan && (
          <button className={buttonClass} onClick={save}>
            {saved ? t("Saved ✓", "已保存 ✓") : t("Save table to notebook", "保存表格到笔记本")}
          </button>
        )}
      </div>
      {error && <p className="text-err">{error}</p>}
      {report && !report.plan && (
        <p className="text-warn" data-accuracy-noplan>
          {report.truncated
            ? t(`A* with h_max stopped after ${MAX_EXPANDED.toLocaleString()} expansions without a plan, so there is no ground truth. Try a smaller instance.`, `h_max 的 A* 在 ${MAX_EXPANDED.toLocaleString()} 次扩展后停止且未找到规划，因此没有真实值。试试更小的实例。`)
            : t("No plan exists, so there is nothing to measure.", "不存在规划，因此无可测量。")}
        </p>
      )}
      {report?.plan && res && (
        <>
          <div className="flex flex-wrap gap-2">
            <Metric label={t("optimal plan", "最优规划")} value={t(`${report.plan.length} actions`, `${report.plan.length} 个动作`)} tone="accent" />
            <Metric label={t("time (this device)", "耗时（本设备）")} value={`${Math.round(res.ms)} ms`} />
            <Metric label={t("unifications", "合一次数")} value={report.matches.toLocaleString()} />
            {withLevel && <Metric label={t("mutex checks", "互斥检查")} value={report.mutexChecks.toLocaleString()} />}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Heuristic accuracy summary", "启发式准确度汇总")}>
              <thead>
                <tr className="border-b border-line text-left text-muted">
                  <th className="px-2 py-1 font-normal">{t("heuristic", "启发式")}</th>
                  <th className="px-2 py-1 font-normal">{t("overestimates", "高估次数")}</th>
                  <th className="px-2 py-1 font-normal">{t("worst over", "最大高估")}</th>
                  <th className="px-2 py-1 font-normal">{t("exact", "精确")}</th>
                  <th className="px-2 py-1 font-normal">{t("mean |h − h*|", "平均 |h − h*|")}</th>
                </tr>
              </thead>
              <tbody>
                {report.summary.map((s) => (
                  <tr key={s.key} className="border-b border-line/60" data-accuracy-summary={s.key}>
                    <td className="px-2 py-1">{names[s.key]}</td>
                    <td className={`px-2 py-1 ${s.overestimates ? "text-warn" : ""}`}>
                      {s.overestimates} / {s.states}
                    </td>
                    <td className="px-2 py-1">{s.maxOver ? `+${s.maxOver}` : "0"}</td>
                    <td className="px-2 py-1">
                      {s.exact} / {s.states}
                    </td>
                    <td className="px-2 py-1">{s.meanAbsError.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="h-56 border border-line bg-surface/50 p-2" aria-hidden>
            <AccuracyChart rows={report.rows} keys={keys} names={names} trueLabel={t("h* (true)", "h*（真实）")} xLabel={t("state on the plan", "规划上的状态")} />
          </div>
          <details className="border border-line" open={report.rows.length <= 8}>
            <summary className="cursor-pointer px-2 py-1 font-mono text-[11px] text-muted">{t(`Every state on the plan (${report.rows.length})`, `规划上的每个状态（${report.rows.length}）`)}</summary>
            <div className="max-h-64 overflow-auto" tabIndex={0} role="region" aria-label={t("Heuristic values per state", "每个状态的启发式值")}>
              <table className="w-full border-collapse font-mono text-[11.5px]">
                <thead>
                  <tr className="border-b border-line text-left text-muted">
                    <th className="px-2 py-1 font-normal">#</th>
                    <th className="px-2 py-1 font-normal">{t("next action", "下一动作")}</th>
                    <th className="px-2 py-1 font-normal">h*</th>
                    {keys.map((k) => (
                      <th key={k} className="px-2 py-1 font-normal">
                        {names[k]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {report.rows.map((r) => (
                    <tr key={r.step} className="border-b border-line/40">
                      <td className="px-2 py-0.5 text-muted">{r.step}</td>
                      <td className="px-2 py-0.5">{r.action || t("(goal)", "（目标）")}</td>
                      <td className="px-2 py-0.5">{r.remaining}</td>
                      {keys.map((k) => {
                        const v = r[k];
                        const over = v !== null && v > r.remaining;
                        return (
                          <td key={k} className={`px-2 py-0.5 ${over ? "text-warn" : ""}`} title={over ? t("overestimate", "高估") : undefined}>
                            {fmt(v)}
                            {over ? " ▲" : ""}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
          <p className="text-xs text-muted">
            {t(
              "▲ marks an overestimate. One optimal plan is one sample of states: a heuristic can look exact here and still mislead the search elsewhere, and a different optimal plan could give different numbers. On a tower of blocks the “serves most” rule removes every overestimate of “first found”; on the road-delivery domain it does not, and A* with it can even return a longer plan. Comparing the two is an experiment, not a verdict.",
              "▲ 表示高估。一个最优规划只是状态的一个样本：某启发式在这里看似精确，在别处仍可能误导搜索；换一个最优规划也可能得到不同的数字。在积木塔上，“服务最多”规则消除了“最先找到”的全部高估；在道路配送领域则不然，用它的 A* 甚至可能返回更长的规划。比较两者是一次实验，而非定论。",
            )}
          </p>
        </>
      )}
    </div>
  );
}
