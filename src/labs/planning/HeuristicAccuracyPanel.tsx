"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useT } from "@/hooks/useT";
import { useLab } from "@/hooks/useLab";
import { CANCELLED, usePlanJobs } from "@/hooks/usePlanJobs";
import { ADMISSIBLE, type AccuracyReport, type HeuristicKey, type SampledReport } from "@/lib/algorithms/heuristicAccuracy";
import type { PlanJobResult, SchemaConfig } from "@/lib/simulation/planJobs";
import type { AccuracyRow } from "@/lib/algorithms/heuristicAccuracy";
import type { HeuristicExplanation } from "@/lib/algorithms/explainHeuristics";
import { Metric, Slider } from "@/components/simulation/StatePanel";
import { btnActive, buttonClass } from "@/components/simulation/Controls";

/** Without a worker, above this many ground actions the GraphPlan level is left out by default (it is quadratic). */
const LEVEL_LIMIT = 300;
const MAX_EXPANDED = 3000;

// Recharts is loaded only when a measurement is shown, keeping it out of the planning page's first load.
const AccuracyChart = dynamic(() => import("./AccuracyChart").then((m) => m.AccuracyChart), { ssr: false });

type Mode = "plan" | "sampled";
type Result = { mode: Mode; report: AccuracyReport; sampled?: SampledReport; ms: number; seed: number; samples: number; walkLength: number };

/**
 * Measures every relaxation heuristic against the true remaining cost h*, in a worker: along one optimal plan,
 * or on states sampled by seeded random walks (each solved optimally). Results save to the notebook as rows.
 */
export function HeuristicAccuracyPanel({ cfg, domainName, groundActions }: { cfg: SchemaConfig; domainName: string; groundActions: number }) {
  const { t } = useT();
  const lab = useLab("planning");
  const jobs = usePlanJobs();
  const [mode, setMode] = useState<Mode>("plan");
  const [withLevel, setWithLevel] = useState(groundActions <= LEVEL_LIMIT);
  const [withHPlus, setWithHPlus] = useState(true);
  const [withLandmarks, setWithLandmarks] = useState(true);
  const [withGrownPDB, setWithGrownPDB] = useState(false);
  const [samples, setSamples] = useState(20);
  const [walkLength, setWalkLength] = useState(12);
  const [seed, setSeed] = useState(1);
  const [res, setRes] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<"" | "states" | "summary">("");
  const [explained, setExplained] = useState<number | null>(null);
  const running = jobs.busy === "accuracy" || jobs.busy === "sampled";

  const names: Record<HeuristicKey, string> = {
    hmax: "h_max",
    hlevel: t("GraphPlan level", "GraphPlan 层数"),
    hplus: "h⁺",
    hlm: t("landmark count", "地标计数"),
    hlmhs: t("landmark hitting set", "地标命中集"),
    hlmucp: t("landmarks · uniform split", "地标 · 均匀划分"),
    hlmocp: t("landmarks · optimal split (LP)", "地标 · 最优划分（LP）"),
    hlmcut: "LM-cut",
    hpdb: t("pattern databases", "模式数据库"),
    hpdbg: t("pattern databases · grown", "模式数据库 · 扩展"),
    hadd: "h_add",
    hffFirst: t("h_FF · first found", "h_FF · 最先找到"),
    hffFF: t("h_FF · serves most", "h_FF · 服务最多"),
  };

  const measure = () => {
    setError(null);
    setSaved("");
    setExplained(null);
    const common = { cfg, withLevel, withHPlus, withLandmarks, withGrownPDB, maxExpanded: MAX_EXPANDED };
    const done = (r: PlanJobResult) => {
      if (r.kind === "accuracy") setRes({ mode: "plan", report: r.report, ms: r.ms, seed, samples, walkLength });
      else if (r.kind === "sampled") setRes({ mode: "sampled", report: r.report, sampled: r.report, ms: r.ms, seed, samples, walkLength });
    };
    const fail = (e: Error) => {
      if (e.message !== CANCELLED) setError(e.message);
    };
    if (mode === "plan") jobs.run({ kind: "accuracy", ...common }).then(done, fail);
    else jobs.run({ kind: "sampled", ...common, samples, walkLength, seed }).then(done, fail);
  };

  const shown = res && res.mode === mode ? res : null;
  const report = shown?.report;
  const fmt = (x: number | null) => (x === null ? "—" : Number.isFinite(x) ? String(x) : "∞");
  const hasData = !!report && report.rows.length > 0;

  const describe = () => {
    if (!shown || !report) return null;
    const summary = report.summary
      .map((s) => `${names[s.key]}: ${s.overestimates}/${s.states} overestimated (max +${s.maxOver}), ${s.exact} exact, mean |error| ${s.meanAbsError.toFixed(2)}`)
      .join("; ");
    const head =
      shown.mode === "plan"
        ? t(`Along an optimal plan of ${report.plan!.length} actions (A* with h_max).`, `沿一个 ${report.plan!.length} 步的最优规划（h_max 的 A*）。`)
        : t(`On ${report.rows.length} states sampled by random walks of 1–${shown.walkLength} steps (seed ${shown.seed}), each solved optimally.`, `在 ${report.rows.length} 个由 1–${shown.walkLength} 步随机游走采样的状态上（种子 ${shown.seed}），每个都求出最优解。`);
    return {
      name: `Planning · heuristic accuracy${shown.mode === "sampled" ? " (sampled)" : ""} · ${domainName}`,
      config: { ...cfg, experiment: shown.mode === "plan" ? "heuristic-accuracy" : "heuristic-accuracy-sampled", withLevel, withHPlus, withLandmarks, withGrownPDB, ...(shown.mode === "sampled" ? { samples: shown.samples, walkLength: shown.walkLength, seed: shown.seed } : {}) },
      text: `${head} ${summary}.`,
    };
  };

  /** One row per state: every heuristic's value next to h*. */
  const save = () => {
    const d = describe();
    if (!d || !shown || !report) return;
    lab.save(
      d.name,
      d.config,
      d.text,
      report.rows.map((r) => ({
        step: r.step,
        [shown.mode === "plan" ? "action" : "sampledFrom"]: r.action,
        remaining: Number.isFinite(r.remaining) ? r.remaining : "∞",
        hmax: r.hmax,
        hlevel: r.hlevel ?? "",
        hplus: r.hplus ?? "",
        hlm: r.hlm ?? "",
        hlmhs: r.hlmhs ?? "",
        hlmucp: r.hlmucp ?? "",
        hlmocp: r.hlmocp ?? "",
        hlmcut: r.hlmcut ?? "",
        hpdb: r.hpdb ?? "",
        hpdbg: r.hpdbg ?? "",
        hadd: r.hadd,
        hffFirst: r.hffFirst,
        hffFF: r.hffFF,
      })),
    );
    setSaved("states");
  };

  /**
   * One row per heuristic (its name, whether it is admissible, and its error statistics), so that a question
   * written in the notebook can name the heuristic that is best or worst on a column.
   */
  const saveSummary = () => {
    const d = describe();
    if (!d || !report) return;
    lab.save(
      `${d.name} · by heuristic`,
      { ...d.config, rows: "by-heuristic" },
      d.text,
      report.summary.map((x) => ({
        heuristic: names[x.key],
        admissible: ADMISSIBLE.has(x.key),
        states: x.states,
        overestimates: x.overestimates,
        worstOver: x.maxOver,
        exact: x.exact,
        meanAbsError: Math.round(x.meanAbsError * 1000) / 1000,
      })),
    );
    setSaved("summary");
  };

  const keys = report?.summary.map((s) => s.key) ?? [];
  const explainedRow = explained === null ? undefined : report?.rows.find((r) => r.step === explained);

  return (
    <div className="mt-3 space-y-2 border-t border-line pt-3 text-[13px]" data-heuristic-accuracy>
      <div className="font-mono text-[11px] uppercase tracking-wider text-muted">{t("How accurate is each heuristic?", "每个启发式有多准确？")}</div>
      <p className="max-w-3xl text-xs text-muted">
        {t(
          "Each heuristic is compared with h*, the true number of actions still needed. Along an optimal plan, h* is read off the plan: every suffix of a shortest plan is itself shortest from the state where it starts (otherwise the whole plan could be shortened), so the i-th state has (plan length − i) actions left. On sampled states, each state comes from a seeded random walk and is solved by A* with h_max. h⁺ is the length of a shortest relaxed plan (delete lists ignored), found by its own search; h_add sums each goal's cheapest relaxed cost. h_max ≤ h⁺ ≤ h*, and h⁺ ≤ h_FF and h⁺ ≤ h_add, always.",
          "每个启发式都与 h*（真正还需要的动作数）比较。沿最优规划时，h* 直接从规划读出：最短规划的每个后缀从其起点出发也是最短的（否则整个规划可以更短），所以第 i 个状态还剩（规划长度 − i）个动作。在采样状态上，每个状态来自带种子的随机游走，并用 h_max 的 A* 求解。h⁺ 是最短松弛规划（忽略删除表）的长度，由单独的搜索求得；h_add 累加每个目标的最便宜松弛代价。总有 h_max ≤ h⁺ ≤ h*，且 h⁺ ≤ h_FF、h⁺ ≤ h_add。",
        )}
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <div role="group" aria-label={t("States to measure on", "测量所用状态")} className="flex gap-1">
          {(["plan", "sampled"] as Mode[]).map((m) => (
            <button key={m} className={m === mode ? btnActive : buttonClass} aria-pressed={m === mode} onClick={() => setMode(m)}>
              {m === "plan" ? t("Along an optimal plan", "沿最优规划") : t("Sampled states", "采样状态")}
            </button>
          ))}
        </div>
        {mode === "sampled" && (
          <>
            <div className="w-32">
              <Slider label={t("samples", "样本数")} value={samples} min={5} max={60} step={5} onChange={setSamples} />
            </div>
            <div className="w-32">
              <Slider label={t("max walk", "最长游走")} value={walkLength} min={2} max={30} onChange={setWalkLength} />
            </div>
            <div className="w-28">
              <Slider label={t("seed", "种子")} value={seed} min={1} max={50} onChange={setSeed} />
            </div>
          </>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1 font-mono text-[11px] text-muted">
          <input type="checkbox" checked={withLevel} onChange={(e) => setWithLevel(e.target.checked)} />
          {t(`include the GraphPlan level (${groundActions} ground actions)`, `包含 GraphPlan 层数（${groundActions} 个基动作）`)}
        </label>
        <label className="flex items-center gap-1 font-mono text-[11px] text-muted">
          <input type="checkbox" checked={withHPlus} onChange={(e) => setWithHPlus(e.target.checked)} />
          {t("include h⁺ (NP-hard: a search per state)", "包含 h⁺（NP 难：每个状态一次搜索）")}
        </label>
        <label className="flex items-center gap-1 font-mono text-[11px] text-muted">
          <input type="checkbox" checked={withLandmarks} onChange={(e) => setWithLandmarks(e.target.checked)} />
          {t("include landmarks", "包含地标")}
        </label>
        <label className="flex items-center gap-1 font-mono text-[11px] text-muted">
          <input type="checkbox" checked={withGrownPDB} onChange={(e) => setWithGrownPDB(e.target.checked)} />
          {t("include grown pattern databases (patterns chosen by hill climbing first)", "包含扩展后的模式数据库（先用爬山法选择模式）")}
        </label>
        <button className={buttonClass} onClick={measure} disabled={running}>
          {running ? t("Measuring…", "测量中…") : mode === "plan" ? t("▶ Measure along an optimal plan", "▶ 沿最优规划测量") : t("▶ Measure on sampled states", "▶ 在采样状态上测量")}
        </button>
        {running && (
          <button className={buttonClass} onClick={jobs.cancel}>
            {t("■ Stop measuring", "■ 停止测量")}
          </button>
        )}
        {hasData && (
          <>
            <button className={buttonClass} onClick={save}>
              {saved === "states" ? t("Saved ✓", "已保存 ✓") : t("Save table to notebook", "保存表格到笔记本")}
            </button>
            <button className={buttonClass} onClick={saveSummary}>
              {saved === "summary" ? t("Summary saved ✓", "汇总已保存 ✓") : t("Save summary by heuristic", "按启发式保存汇总")}
            </button>
          </>
        )}
      </div>
      {running && jobs.progress && (
        <p className="font-mono text-[11px] text-muted" aria-live="polite" data-accuracy-progress>
          {t(`solved ${jobs.progress.done} of ${jobs.progress.total} sampled states…`, `已求解 ${jobs.progress.done} / ${jobs.progress.total} 个采样状态…`)}
        </p>
      )}
      {error && <p className="text-err">{error}</p>}
      {saved === "summary" && (
        <p className="text-xs" data-summary-saved>
          {t("One row per heuristic is in the notebook. ", "笔记本中已有每个启发式一行的汇总。")}
          <a className="text-accent underline" href="/notebook#my-questions">
            {t("Write a question about it", "就此写一道题")}
          </a>
          {t(": choose multiple choice, link this experiment, and the answer can be the heuristic with the most overestimates or the lowest error.", "：选择多项选择，链接此实验，答案可以是高估最多或误差最小的启发式。")}
        </p>
      )}
      {shown?.mode === "plan" && report && !report.plan && (
        <p className="text-warn" data-accuracy-noplan>
          {report.truncated
            ? t(`A* with h_max stopped after ${MAX_EXPANDED.toLocaleString()} expansions without a plan, so there is no ground truth. Try a smaller instance.`, `h_max 的 A* 在 ${MAX_EXPANDED.toLocaleString()} 次扩展后停止且未找到规划，因此没有真实值。试试更小的实例。`)
            : t("No plan exists, so there is nothing to measure.", "不存在规划，因此无可测量。")}
        </p>
      )}
      {shown && report && hasData && (
        <>
          {report.costs && (
            <p className="text-xs text-muted" data-accuracy-costs>
              {t(
                "Road lengths are on: h* is the cheapest remaining cost (read off a cheapest plan, or from A* with the cost-aware h_max on sampled states), and every heuristic adds up costs, including h⁺ (a cheapest relaxed plan) and the explain view.",
                "道路长度已开启：h* 是最便宜的剩余代价（从最便宜规划读出，采样状态则用考虑代价的 h_max 的 A* 求得），每个启发式都累加代价，包括 h⁺（最便宜松弛规划）和解释视图。",
              )}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {shown.mode === "plan" ? (
              <Metric label={t("optimal plan", "最优规划")} value={report.costs ? t(`cost ${report.rows[0]?.remaining} · ${report.plan!.length} actions`, `代价 ${report.rows[0]?.remaining} · ${report.plan!.length} 个动作`) : t(`${report.plan!.length} actions`, `${report.plan!.length} 个动作`)} tone="accent" />
            ) : (
              <>
                <Metric label={t("states measured", "测量的状态")} value={report.rows.length} tone="accent" />
                {shown.sampled!.deadEnds > 0 && <Metric label={t("dead ends (h* = ∞)", "死路（h* = ∞）")} value={shown.sampled!.deadEnds} tone="warn" />}
                {shown.sampled!.unsolved > 0 && <Metric label={t("unsolved within cap", "上限内未解")} value={shown.sampled!.unsolved} tone="warn" />}
                {shown.sampled!.duplicates > 0 && <Metric label={t("repeats skipped", "跳过的重复")} value={shown.sampled!.duplicates} />}
              </>
            )}
            <Metric label={t("time (this device)", "耗时（本设备）")} value={`${Math.round(shown.ms)} ms`} />
            <Metric label={t("unifications", "合一次数")} value={report.matches.toLocaleString()} />
            {keys.includes("hlevel") && <Metric label={t("mutex checks", "互斥检查")} value={report.mutexChecks.toLocaleString()} />}
            {keys.includes("hplus") && <Metric label={t("h⁺ relaxed states expanded", "h⁺ 扩展的松弛状态")} value={report.hPlusExpanded.toLocaleString()} />}
            {report.hPlusCapped > 0 && <Metric label={t("h⁺ capped (shown as —)", "h⁺ 达上限（显示为 —）")} value={report.hPlusCapped} tone="warn" />}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Heuristic accuracy summary", "启发式准确度汇总")}>
              <thead>
                <tr className="border-b border-line text-left text-muted">
                  <th className="px-2 py-1 font-normal">{t("heuristic", "启发式")}</th>
                  <th className="px-2 py-1 font-normal">{t("admissible", "可采纳")}</th>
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
                    <td className="px-2 py-1 text-muted">{ADMISSIBLE.has(s.key) ? t("yes", "是") : t("no", "否")}</td>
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
            <AccuracyChart
              mode={shown.mode}
              rows={report.rows}
              keys={keys}
              names={names}
              trueLabel={t("h* (true)", "h*（真实）")}
              xLabel={shown.mode === "plan" ? t("state on the plan", "规划上的状态") : t("h* (true remaining cost)", "h*（真实剩余代价）")}
            />
          </div>
          <details className="border border-line" open={report.rows.length <= 8}>
            <summary className="cursor-pointer px-2 py-1 font-mono text-[11px] text-muted">{shown.mode === "plan" ? t(`Every state on the plan (${report.rows.length}) · click a number to explain it`, `规划上的每个状态（${report.rows.length}）· 点击编号查看解释`) : t(`Every sampled state, by h* (${report.rows.length}) · click a number to explain it`, `每个采样状态，按 h* 排序（${report.rows.length}）· 点击编号查看解释`)}</summary>
            <div className="max-h-64 overflow-auto" tabIndex={0} role="region" aria-label={t("Heuristic values per state", "每个状态的启发式值")}>
              <table className="w-full border-collapse font-mono text-[11.5px]">
                <thead>
                  <tr className="border-b border-line text-left text-muted">
                    <th className="px-2 py-1 font-normal">#</th>
                    <th className="px-2 py-1 font-normal">{shown.mode === "plan" ? t("next action", "下一动作") : t("sampled from", "采样自")}</th>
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
                      <td className="px-2 py-0.5 text-muted">
                        <button className={`underline decoration-dotted ${explained === r.step ? "text-accent" : ""}`} onClick={() => setExplained(r.step)} aria-label={t(`Explain the numbers of state ${r.step}`, `解释状态 ${r.step} 的数值`)}>
                          {r.step}
                        </button>
                      </td>
                      <td className="px-2 py-0.5">{shown.mode === "plan" ? r.action || t("(goal)", "（目标）") : t(r.action, r.action.replace(/^walk of (\d+)$/, "$1 步游走"))}</td>
                      <td className="px-2 py-0.5">{fmt(r.remaining)}</td>
                      {keys.map((k) => {
                        const v = r[k];
                        const over = v !== null && Number.isFinite(r.remaining) && v > r.remaining;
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
          {explainedRow && <ExplainState key={`${shown.mode}-${explainedRow.step}-${shown.ms}`} cfg={cfg} row={explainedRow} />}
          <p className="text-xs text-muted">
            {t(
              "▲ marks an overestimate. A handful of states is a sample, not a proof: a heuristic can look exact here and still mislead the search elsewhere, and other plans or seeds can give different numbers. On towers of blocks the “serves most” rule removes every overestimate of “first found”; on the road-delivery domain it does not, although h⁺ there equals h* on every state of the optimal plan, so the error comes from extracting a relaxed plan greedily, not from the relaxation itself. Comparing them is an experiment, not a verdict.",
              "▲ 表示高估。少量状态只是样本，不是证明：某启发式在这里看似精确，在别处仍可能误导搜索；换别的规划或种子也可能得到不同的数字。在积木塔上，“服务最多”规则消除了“最先找到”的全部高估；在道路配送领域则不然，尽管那里最优规划上每个状态的 h⁺ 都等于 h*，所以误差来自贪心地提取松弛规划，而非松弛本身。比较它们是一次实验，而非定论。",
            )}
          </p>
        </>
      )}
    </div>
  );
}

/** Everything behind one row's numbers, computed in its own worker so the table stays usable. */
function ExplainState({ cfg, row }: { cfg: SchemaConfig; row: AccuracyRow }) {
  const { t } = useT();
  const jobs = usePlanJobs();
  const { run } = jobs;
  const [ex, setEx] = useState<HeuristicExplanation | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    run({ kind: "explain", cfg, state: row.state }).then(
      (r) => r.kind === "explain" && setEx(r.explanation),
      (e: Error) => e.message !== CANCELLED && setError(e.message),
    );
  }, [cfg, row.state, run]);
  const n = (x: number | null) => (x === null ? "—" : Number.isFinite(x) ? String(+x.toFixed(3)) : "∞");
  const list = (xs: { action: string; layer: number; cost: number }[]) => (
    <ol className="list-none pl-0">
      {xs.map((x) => (
        <li key={x.action}>
          <span className="text-muted">{t(`layer ${x.layer}`, `第 ${x.layer} 层`)}</span> {x.action}
          {ex?.costs && <span className="text-muted">{t(` · cost ${x.cost}`, ` · 代价 ${x.cost}`)}</span>}
        </li>
      ))}
    </ol>
  );
  return (
    <div className="space-y-2 border border-line p-2 text-[12px]" data-explain-state>
      <div className="font-mono text-[11px] uppercase tracking-wider text-muted">
        {t(`Why these numbers? State ${row.step} (h* = ${n(row.remaining)})`, `为什么是这些数？状态 ${row.step}（h* = ${n(row.remaining)}）`)}
      </div>
      {error && <p className="text-err">{error}</p>}
      {!ex && !error && <p className="font-mono text-[11px] text-muted">{t("Working it out in the background…", "正在后台计算…")}</p>}
      {ex && (
        <div className="grid gap-3 font-mono text-[11.5px] md:grid-cols-2">
          <section>
            <h4 className="mb-1 font-sans text-[12px] text-fg">{t("Goals: h_max takes the largest layer, h_add sums the costs", "目标：h_max 取最大层，h_add 把代价相加")}</h4>
            <table className="w-full border-collapse">
              <thead>
                <tr className="text-left text-muted">
                  <th className="pr-2 font-normal">{t("goal", "目标")}</th>
                  <th className="pr-2 font-normal">{ex.costs ? t("h_max cost", "h_max 代价") : t("layer", "层")}</th>
                  <th className="font-normal">{t("h_add cost", "h_add 代价")}</th>
                </tr>
              </thead>
              <tbody>
                {ex.goals.map((g) => (
                  <tr key={g.goal}>
                    <td className="pr-2">{g.goal}{g.holds ? t(" ✓ holds", " ✓ 已成立") : ""}</td>
                    <td className="pr-2">{n(g.layer)}</td>
                    <td>{n(g.addCost)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-1 text-muted">
              h_max = {n(ex.hmax)} · h_add = {ex.goals.map((g) => n(g.addCost)).join(" + ")} = {n(ex.hadd)}
            </p>
          </section>
          <section>
            <h4 className="mb-1 font-sans text-[12px] text-fg">
              {ex.costs
                ? t(`h⁺: a cheapest relaxed plan (${ex.hplusPlan ? `cost ${n(ex.hplus)}, ${ex.hplusPlan.length} actions` : "search capped"})`, `h⁺：最便宜松弛规划（${ex.hplusPlan ? `代价 ${n(ex.hplus)}，${ex.hplusPlan.length} 个动作` : "搜索达上限"}）`)
                : t(`h⁺: a shortest relaxed plan (${ex.hplusPlan ? ex.hplusPlan.length : "search capped"})`, `h⁺：最短松弛规划（${ex.hplusPlan ? ex.hplusPlan.length : "搜索达上限"}）`)}
            </h4>
            {ex.hplusPlan ? <p>{ex.hplusPlan.join(" · ") || t("(nothing to do)", "（无需动作）")}</p> : <p className="text-muted">—</p>}
          </section>
          <section>
            <h4 className="mb-1 font-sans text-[12px] text-fg">{ex.costs ? t(`h_FF, first found (cost ${ex.hffFirst}, ${ex.relaxedFirst.length} actions)`, `h_FF，最先找到（代价 ${ex.hffFirst}，${ex.relaxedFirst.length} 个动作）`) : t(`h_FF, first found (${ex.relaxedFirst.length})`, `h_FF，最先找到（${ex.relaxedFirst.length}）`)}</h4>
            {list(ex.relaxedFirst)}
          </section>
          <section>
            <h4 className="mb-1 font-sans text-[12px] text-fg">{ex.costs ? t(`h_FF, serves most (cost ${ex.hffFF}, ${ex.relaxedFF.length} actions)`, `h_FF，服务最多（代价 ${ex.hffFF}，${ex.relaxedFF.length} 个动作）`) : t(`h_FF, serves most (${ex.relaxedFF.length})`, `h_FF，服务最多（${ex.relaxedFF.length}）`)}</h4>
            {list(ex.relaxedFF)}
          </section>
          <section className="md:col-span-2">
            <h4 className="mb-1 font-sans text-[12px] text-fg">{ex.costs ? t(`LM-cut = ${n(ex.lmcutValue)}: each cut, a set of actions of which every plan must use one, adds the cheapest remaining cost in it`, `LM-cut = ${n(ex.lmcutValue)}：每个割（每个规划必须用到其一的一组动作）加上其中最便宜的剩余代价`) : t(`LM-cut = ${n(ex.lmcutValue)}: one per cut, each cut a set of actions of which every plan must use one`, `LM-cut = ${n(ex.lmcutValue)}：每个割计 1，每个割都是一组每个规划必须用到其一的动作`)}</h4>
            <ol className="list-decimal pl-6">
              {ex.lmcut.map((c, i) => (
                <li key={i}>
                  <span className="text-muted">+{c.cost}</span> {c.actions.join(" | ")}
                </li>
              ))}
            </ol>
          </section>
          <section className="md:col-span-2" data-explain-pdb>
            <h4 className="mb-1 font-sans text-[12px] text-fg">{t(`Pattern databases = ${n(ex.pdbValue)}: the largest abstract distance over the patterns (one per goal: the facts that mention its objects)`, `模式数据库 = ${n(ex.pdbValue)}：各模式中最大的抽象距离（每个目标一个模式：提及其对象的事实）`)}</h4>
            <ul className="list-none pl-0">
              {ex.patterns.map((x) => (
                <li key={x.goal}>
                  {x.goal}: <span className="text-muted">{t(`${x.facts} facts, ${x.states} abstract states`, `${x.facts} 个事实，${x.states} 个抽象状态`)}</span> → {x.dropped ? t("dropped (too large)", "已舍弃（过大）") : n(x.value)}
                </li>
              ))}
            </ul>
          </section>
          <section className="md:col-span-2">
            <h4 className="mb-1 font-sans text-[12px] text-fg">
              {t(
                `Landmarks (${ex.landmarks.length}): uniform split ${n(ex.uniformValue)}, optimal split ${n(ex.optimalValue)}, hitting set ${ex.hittingSet ? ex.hittingSet.length : "—"}`,
                `地标（${ex.landmarks.length}）：均匀划分 ${n(ex.uniformValue)}，最优划分 ${n(ex.optimalValue)}，命中集 ${ex.hittingSet ? ex.hittingSet.length : "—"}`,
              )}
            </h4>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="text-left text-muted">
                    <th className="pr-2 font-normal">{t("landmark", "地标")}</th>
                    <th className="pr-2 font-normal">{t("layer", "层")}</th>
                    <th className="pr-2 font-normal">{t("uniform", "均匀")}</th>
                    <th className="pr-2 font-normal">{t("optimal", "最优")}</th>
                    <th className="font-normal">{t("achievers (one must be used)", "达成动作（必须用其一）")}</th>
                  </tr>
                </thead>
                <tbody>
                  {ex.landmarks.map((l) => (
                    <tr key={l.fact} className="align-top">
                      <td className="pr-2">{l.fact}</td>
                      <td className="pr-2">{l.layer}</td>
                      <td className="pr-2">{n(l.uniform)}</td>
                      <td className="pr-2">{n(l.optimal)}</td>
                      <td>
                        {l.achievers.map((a) => (
                          <span key={a} className={`mr-1 inline-block ${ex.hittingSet?.includes(a) ? "text-accent" : "text-muted"}`}>
                            {a}
                          </span>
                        ))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-1 font-sans text-xs text-muted">
              {t(
                "Highlighted achievers form a smallest hitting set: they meet every landmark's set. The uniform split gives each action's cost 1 in equal shares to the landmarks it can achieve, and each landmark takes its cheapest share; the optimal split chooses the shares by linear programming. Both sums are rounded up, since plans have whole lengths.",
                "高亮的达成动作构成一个最小命中集：它们与每个地标的集合都相交。均匀划分把每个动作的代价 1 平均分给它能达成的地标，每个地标取最便宜的份额；最优划分用线性规划选择份额。两个和都向上取整，因为规划长度是整数。",
              )}
            </p>
          </section>
        </div>
      )}
    </div>
  );
}
