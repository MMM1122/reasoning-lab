"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { useLab } from "@/hooks/useLab";
import { CANCELLED, usePlanJobs } from "@/hooks/usePlanJobs";
import { MERGE_STRATEGIES, type MasCompareRow, type MasStep, type MasSweep, type MergeStrategy } from "@/lib/algorithms/mas";
import { Metric, Panel } from "@/components/simulation/StatePanel";
import { buttonClass, selectClass } from "@/components/simulation/Controls";
import { PROBLEM_LABELS, PROBLEM_SOURCES } from "./problemSources";
import { MasLeaguePanel } from "./MasLeaguePanel";

const BOUNDS = [4, 16, 64, 256, 1024, Infinity];
const fmt = (b: number) => (b === Infinity ? "∞" : String(b));
const num = (x: number) => (x === Infinity ? "∞" : String(+x.toFixed(2)));

type Result = { r: MasSweep; ms: number; source: string; prediction: string; key: string };
type Compare = { rows: MasCompareRow[]; hStar: number | null; bound: number; source: string };
const COMPARE_BOUNDS = [16, 64, 256];

/** Merge-and-shrink: build the abstraction under several size bounds and watch h(start) and A*'s effort change. */
export function MergeShrinkPanel() {
  const { t, tb } = useT();
  const lab = useLab("planning");
  const jobs = usePlanJobs();
  const [source, setSource] = useState("gripper3");
  const [prediction, setPrediction] = useState("");
  const [res, setRes] = useState<Result | null>(null);
  const [detail, setDetail] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [strategy, setStrategy] = useState<MergeStrategy>("linear-goal");
  const [labelReduction, setLabelReduction] = useState(false);
  const [cmpBound, setCmpBound] = useState(64);
  const [cmp, setCmp] = useState<Compare | null>(null);
  const running = jobs.busy === "mas";
  const comparing = jobs.busy === "mascompare";
  const optKey = `${source}|${strategy}|${labelReduction}`;
  const strategyName: Record<MergeStrategy, string> = {
    "linear-goal": t("linear, goal facts first", "线性，目标事实优先"),
    "linear-random": t("linear, random order (seed 1)", "线性，随机顺序（种子 1）"),
    "shared-labels": t("non-linear, most shared actions", "非线性，共享动作最多"),
    lookahead: t("non-linear, look-ahead on h(start)", "非线性，按 h(start) 前瞻"),
    "lookahead-sampled": t("non-linear, look-ahead on 40 sampled states", "非线性，按 40 个采样状态前瞻"),
  };
  const runCompare = () => {
    setError(null);
    const src = source,
      b = cmpBound;
    jobs.run({ kind: "mascompare", source: PROBLEM_SOURCES[src], bound: b, seed: 1 }).then(
      (r) => r.kind === "mascompare" && setCmp({ rows: r.rows, hStar: r.hStar, bound: b, source: src }),
      (e: Error) => e.message !== CANCELLED && setError(e.message),
    );
  };
  const run = () => {
    setError(null);
    const src = source,
      pred = prediction,
      k = optKey;
    jobs.run({ kind: "mas", source: PROBLEM_SOURCES[src], bounds: BOUNDS, options: { strategy, labelReduction, seed: 1 } }).then(
      (r) => {
        if (r.kind !== "mas") return;
        setRes({ r: r.result, ms: r.ms, source: src, prediction: pred, key: k });
        setDetail(null);
      },
      (e: Error) => e.message !== CANCELLED && setError(e.message),
    );
  };
  const shown = res && res.key === optKey ? res : null;
  const shownCmp = cmp && cmp.source === source ? cmp : null;
  const unlimited = shown?.r.rows.find((x) => x.bound === Infinity && !x.error);
  const shrinkText: Record<MasStep["shrink"], string> = {
    none: t("no shrink needed", "无需收缩"),
    bisim: t("bisimulation (exact)", "互模拟（精确）"),
    h: t("equal h only (exact now)", "仅合并相同 h（当前精确）"),
    lossy: t("different h combined (lossy)", "合并不同 h（有损）"),
  };
  const detailRow = shown && detail !== null ? shown.r.rows[detail] : null;
  return (
    <Panel title={t("Merge-and-shrink · an abstraction built bottom-up", "合并与收缩 · 自底向上构建的抽象")}>
      <div className="space-y-3 text-[13px]" data-mas>
        <p className="max-w-3xl text-xs text-muted">
          {t(
            "Pattern databases keep some facts and forget the rest. Merge-and-shrink builds its abstraction instead: start with a two-state system per fact (false, true), then repeatedly merge (the synchronised product, where an action moves both parts at once) and shrink (combine abstract states when the product would exceed a bound N). Combining states only adds shortcuts, so the abstract distance never overestimates. States with the same goal distance are combined first, which loses nothing now; a bisimulation (states that lead into the same blocks under every action) loses nothing later either. Only when N is smaller than the number of distinct distances are different distances combined.",
            "模式数据库保留一些事实、忘掉其余。合并与收缩则是构建抽象：从每个事实一个两状态系统（假、真）开始，反复合并（同步积：一个动作同时移动两部分）与收缩（当积会超过界限 N 时合并抽象状态）。合并状态只会增加捷径，所以抽象距离从不高估。先合并目标距离相同的状态，此刻不丢信息；互模拟（在每个动作下都进入相同块的状态）以后也不丢信息。只有当 N 小于不同距离的个数时，才会合并不同的距离。",
          )}
        </p>
        <label className="flex flex-col gap-1 font-mono text-[11px] text-muted">
          {t("Problem", "问题")}
          <select className={`${selectClass} max-w-full`} value={source} onChange={(e) => setSource(e.target.value)} aria-label={t("Merge-and-shrink problem", "合并与收缩问题")}>
            {Object.keys(PROBLEM_SOURCES).map((k) => (
              <option key={k} value={k}>
                {tb(PROBLEM_LABELS[k])}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap items-end gap-4">
          <label className="flex flex-col gap-1 font-mono text-[11px] text-muted">
            {t("Merge strategy", "合并策略")}
            <select className={selectClass} value={strategy} onChange={(e) => setStrategy(e.target.value as MergeStrategy)} aria-label={t("Merge strategy", "合并策略")}>
              {MERGE_STRATEGIES.map((m) => (
                <option key={m} value={m}>
                  {strategyName[m]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-[12px]">
            <input type="checkbox" checked={labelReduction} onChange={(e) => setLabelReduction(e.target.checked)} />
            {t("Label reduction", "标签约简")}
          </label>
        </div>
        <p className="max-w-3xl text-[11px] text-muted">
          {t(
            "A linear strategy adds one fact at a time to a single growing system; the non-linear one repeatedly merges whichever two systems share the most actions that matter to both, so two composite systems can be merged. Label reduction treats two actions as one when they behave identically in every system other than the one being merged (and cost the same): the product is unchanged, but shrinking sees fewer kinds of transition, so a bisimulation of the same size can keep more.",
            "线性策略每次向一个不断增长的系统加入一个事实；非线性策略反复合并共享最多相关动作的两个系统，因此可以合并两个复合系统。标签约简：当两个动作在除被合并系统以外的每个系统中行为相同（且代价相同）时，把它们视为同一个动作：积不变，但收缩时看到的转移种类更少，同样大小的互模拟能保留更多信息。",
          )}
        </p>
        <div className="border border-line bg-surface/70 p-3">
          <div className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</div>
          <label className="mt-1 flex flex-wrap items-center gap-2">
            <span>{t("With no bound (N = ∞), h(start) will be…", "没有界限（N = ∞）时，h(start) 会……")}</span>
            <select className={selectClass} value={prediction} onChange={(e) => setPrediction(e.target.value)} aria-label={t("Merge-and-shrink prediction", "合并与收缩预测")}>
              <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
              <option value="below">{t("still below h*: it is an abstraction", "仍低于 h*：它是抽象")}</option>
              <option value="exact">{t("exactly h*", "恰好等于 h*")}</option>
              <option value="above">{t("above h* on some problems", "在某些问题上高于 h*")}</option>
            </select>
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button className={buttonClass} onClick={run} disabled={running || !prediction}>
            {running ? t("Building…", "构建中…") : t(`▶ Build with N = ${BOUNDS.map(fmt).join(", ")} and run A*`, `▶ 以 N = ${BOUNDS.map(fmt).join(", ")} 构建并运行 A*`)}
          </button>
          {running && (
            <button className={buttonClass} onClick={jobs.cancel}>
              {t("■ Stop", "■ 停止")}
            </button>
          )}
          {shown && (
            <button
              className={buttonClass}
              onClick={() =>
                lab.save(
                  `Planning · merge-and-shrink · ${tb(PROBLEM_LABELS[shown.source])}`,
                  { experiment: "merge-and-shrink", problem: shown.source, bounds: BOUNDS.map(fmt), prediction: shown.prediction },
                  `h* = ${shown.r.hStar ?? "—"}; uniform-cost search expands ${shown.r.ucsExpanded}. ` + shown.r.rows.map((x) => (x.error ? `N=${fmt(x.bound)}: too large` : `N=${fmt(x.bound)}: h(start) ${num(x.hInit)}, A* ${x.expanded}`)).join("; "),
                  shown.r.rows.map((x) => ({ bound: fmt(x.bound), hStart: x.error ? "" : num(x.hInit), peakStates: x.peak, lossy: x.lossy, expanded: x.error ? "" : x.expanded, buildMs: Math.round(x.buildMs), error: x.error ?? "" })),
                )
              }
            >
              {t("Save to notebook", "保存到笔记本")}
            </button>
          )}
        </div>
        {running && jobs.progress && (
          <p className="font-mono text-[11px] text-muted" aria-live="polite">
            {t(`${jobs.progress.done} of ${jobs.progress.total} bounds built…`, `已构建 ${jobs.progress.done} / ${jobs.progress.total} 个界限…`)}
          </p>
        )}
        {error && <p className="text-err">{error}</p>}
        {shown && (
          <div className="space-y-2" data-mas-result>
            {shown.prediction && unlimited && shown.r.hStar !== null && (
              <p className={shown.prediction === "exact" ? "text-solution" : "text-warn"} data-mas-verdict>
                {t(
                  `With no bound, h(start) = ${num(unlimited.hInit)} and h* = ${shown.r.hStar}. Merging every relevant fact without shrinking rebuilds the real state space (unreachable and dead states pruned), so the abstract distance is the true distance: exactly h*. It can never be above h*, at any bound, because shrinking only adds shortcuts. The price is size: ${unlimited.peak.toLocaleString()} abstract states at the peak.`,
                  `没有界限时，h(start) = ${num(unlimited.hInit)}，h* = ${shown.r.hStar}。不收缩地合并所有相关事实就重建了真实状态空间（剪去不可达和死状态），所以抽象距离就是真实距离：恰好等于 h*。在任何界限下它都不会高于 h*，因为收缩只增加捷径。代价是规模：峰值有 ${unlimited.peak.toLocaleString()} 个抽象状态。`,
                )}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Metric label="h*" value={shown.r.hStar ?? "—"} tone="accent" />
              <Metric label={t("uniform-cost search expands", "一致代价搜索扩展")} value={shown.r.ucsExpanded.toLocaleString()} />
              <Metric label={t("facts merged", "合并的事实")} value={shown.r.order.length} />
              <Metric label={t("irrelevant facts left out", "略去的无关事实")} value={shown.r.irrelevant.length} />
              {shown.r.labelReduction && <Metric label={t("labels after reduction", "约简后的标签")} value={`${shown.r.rows.find((x) => !x.error)?.labels ?? "—"} / ${shown.r.actions}`} />}
              <Metric label={t("time (this device)", "耗时（本设备）")} value={`${Math.round(shown.ms)} ms`} />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Merge-and-shrink by bound", "按界限的合并与收缩")}>
                <thead>
                  <tr className="border-b border-line text-left text-muted">
                    <th className="px-2 py-1 font-normal">N</th>
                    <th className="px-2 py-1 font-normal">{t("peak states", "峰值状态")}</th>
                    <th className="px-2 py-1 font-normal">h(start)</th>
                    <th className="px-2 py-1 font-normal">{t("A* expanded", "A* 扩展")}</th>
                    <th className="px-2 py-1 font-normal">{t("plan cost", "规划代价")}</th>
                    <th className="px-2 py-1 font-normal">{t("lossy shrink", "有损收缩")}</th>
                    <th className="px-2 py-1 font-normal">{t("build ms", "构建 ms")}</th>
                    <th className="px-2 py-1 font-normal" />
                  </tr>
                </thead>
                <tbody>
                  {shown.r.rows.map((x, i) => (
                    <tr key={i} className={`border-b border-line/40 ${!x.error && x.hInit === shown.r.hStar ? "text-accent" : ""}`} data-mas-row={fmt(x.bound)}>
                      <td className="px-2 py-0.5">{fmt(x.bound)}</td>
                      {x.error ? (
                        <td className="px-2 py-0.5 text-warn" colSpan={6}>
                          {t("too large to build here", "太大，无法在此构建")}
                        </td>
                      ) : (
                        <>
                          <td className="px-2 py-0.5">{x.peak.toLocaleString()}</td>
                          <td className="px-2 py-0.5">{num(x.hInit)}</td>
                          <td className="px-2 py-0.5">
                            {x.expanded.toLocaleString()}
                            {x.truncated ? "+" : ""}
                          </td>
                          <td className="px-2 py-0.5">{x.cost ?? "—"}</td>
                          <td className="px-2 py-0.5">{x.lossy ? t("yes", "是") : t("no", "否")}</td>
                          <td className="px-2 py-0.5 text-muted">{Math.round(x.buildMs)}</td>
                        </>
                      )}
                      <td className="px-2 py-0.5">
                        {!x.error && (
                          <button className="text-accent underline-offset-2 hover:underline" onClick={() => setDetail(detail === i ? null : i)} aria-expanded={detail === i}>
                            {detail === i ? t("hide steps", "隐藏步骤") : t("steps", "步骤")}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {detailRow && (
              <div className="overflow-x-auto" data-mas-steps>
                <div className="font-mono text-[11px] text-muted">
                  {shown.r.strategy === "shared-labels"
                    ? t(`Merge steps at N = ${fmt(detailRow.bound)}; [k] is the system made at step k.`, `N = ${fmt(detailRow.bound)} 时的合并步骤；[k] 表示第 k 步得到的系统。`)
                    : t(`Merge steps at N = ${fmt(detailRow.bound)}, starting from ${shown.r.order[0]}`, `N = ${fmt(detailRow.bound)} 时的合并步骤，起点为 ${shown.r.order[0]}`)}
                </div>
                <table className="w-full border-collapse font-mono text-[11px]" aria-label={t("Merge steps", "合并步骤")}>
                  <thead>
                    <tr className="border-b border-line text-left text-muted">
                      <th className="px-2 py-1 font-normal">#</th>
                      <th className="px-2 py-1 font-normal">{t("merge in", "并入")}</th>
                      <th className="px-2 py-1 font-normal">{t("sizes merged", "合并的规模")}</th>
                      <th className="px-2 py-1 font-normal">{t("product", "积")}</th>
                      <th className="px-2 py-1 font-normal">{t("after pruning", "剪枝后")}</th>
                      <th className="px-2 py-1 font-normal">{t("shrink", "收缩")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detailRow.steps.map((st, i) => (
                      <tr key={i} className={`border-b border-line/30 ${st.shrink === "lossy" ? "text-warn" : ""}`}>
                        <td className="px-2 py-0.5 text-muted">{i + 1}</td>
                        <td className="px-2 py-0.5">{st.fact}</td>
                        <td className="px-2 py-0.5">
                          {st.before} × {st.right}
                        </td>
                        <td className="px-2 py-0.5">{st.product}</td>
                        <td className="px-2 py-0.5">{st.after}</td>
                        <td className="px-2 py-0.5">{shrinkText[st.shrink]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="max-w-3xl text-xs text-muted">
              {t(
                "Read the table as a trade: a larger N costs more precomputation and memory and usually buys a larger h(start) and fewer A* expansions. It is not guaranteed to be monotone, because which states get combined depends on the bound at every step. Real planners choose merge orders more cleverly than the five here and use further shrink strategies; this is a teaching sketch.",
                "把这张表看作一种交换：更大的 N 需要更多预计算和内存，通常换来更大的 h(start) 和更少的 A* 扩展。这并不保证单调，因为每一步合并哪些状态取决于界限。真实的规划器选择合并顺序的方法比这里的五种更巧妙，还使用其他收缩策略；这是一个教学示意。",
              )}
            </p>
          </div>
        )}
        <div className="space-y-2 border-t border-line pt-3" data-mas-compare>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 font-mono text-[11px] text-muted">
              {t("Compare all strategies at N =", "在 N = 处比较所有策略")}
              <select className={selectClass} value={cmpBound} onChange={(e) => setCmpBound(Number(e.target.value))} aria-label={t("Comparison bound", "比较界限")}>
                {COMPARE_BOUNDS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </label>
            <button className={buttonClass} onClick={runCompare} disabled={comparing || running}>
              {comparing ? t("Comparing…", "比较中…") : t("▶ Compare 5 strategies × label reduction", "▶ 比较 5 种策略 × 标签约简")}
            </button>
          </div>
          {shownCmp && (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Merge strategies compared", "合并策略比较")}>
                <thead>
                  <tr className="border-b border-line text-left text-muted">
                    <th className="px-2 py-1 font-normal">{t("strategy", "策略")}</th>
                    <th className="px-2 py-1 font-normal">{t("label reduction", "标签约简")}</th>
                    <th className="px-2 py-1 font-normal">{t("labels", "标签")}</th>
                    <th className="px-2 py-1 font-normal">h(start)</th>
                    <th className="px-2 py-1 font-normal">{t("A* expanded", "A* 扩展")}</th>
                    <th className="px-2 py-1 font-normal">{t("trial merges", "试合并")}</th>
                    <th className="px-2 py-1 font-normal">{t("build ms", "构建 ms")}</th>
                  </tr>
                </thead>
                <tbody>
                  {shownCmp.rows.map((x, i) => (
                    <tr key={i} className={`border-b border-line/40 ${!x.error && x.hInit === shownCmp.hStar ? "text-accent" : ""}`} data-mas-compare-row={`${x.strategy}${x.labelReduction ? "+lr" : ""}`}>
                      <td className="px-2 py-0.5">{strategyName[x.strategy]}</td>
                      <td className="px-2 py-0.5">{x.labelReduction ? t("on", "开") : t("off", "关")}</td>
                      {x.error ? (
                        <td className="px-2 py-0.5 text-warn" colSpan={5}>
                          {t("too large to build here", "太大，无法在此构建")}
                        </td>
                      ) : (
                        <>
                          <td className="px-2 py-0.5">{x.labels}</td>
                          <td className="px-2 py-0.5">{num(x.hInit)}</td>
                          <td className="px-2 py-0.5">{x.expanded.toLocaleString()}</td>
                          <td className="px-2 py-0.5" data-mas-trials>{x.trials || "—"}</td>
                          <td className="px-2 py-0.5 text-muted">{Math.round(x.buildMs)}</td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-1 text-[11px] text-muted">{t(`h* = ${shownCmp.hStar ?? "—"}. Same bound, same problem: only the order of merging and the labels differ.`, `h* = ${shownCmp.hStar ?? "—"}。同样的界限、同样的问题：只有合并顺序和标签不同。`)}</p>
              <p className="mt-1 max-w-3xl text-[11px] text-muted" data-mas-lookahead-note>
                {t(
                  "The look-ahead strategy tries up to 8 candidate merges on copies at every step (the “trial merges” column), shrinks each as the real merge would, and keeps the one whose product gives the start state the highest h. It is greedy and one step deep: a merge that looks best now can leave worse merges for later, so it can end with a lower h(start) than a fixed order, and a higher h(start) does not guarantee fewer A* expansions, because A* also meets the heuristic at every other state. Each trial costs a product and a shortest-path pass, which the build time shows.",
                  "前瞻策略在每一步都在副本上试最多 8 个候选合并（“试合并”一列），像真实合并那样收缩每个副本，并保留让起始状态 h 最高的那个。它是贪心的、只看一步：现在看起来最好的合并可能把更差的合并留到后面，所以最终的 h(start) 可能低于固定顺序；而且更高的 h(start) 并不保证更少的 A* 扩展，因为 A* 还会在所有其他状态上用到启发式。每次试合并都要一次乘积和一次最短路计算，构建时间会体现出来。",
                )}
              </p>
            </div>
          )}
        </div>
        <MasLeaguePanel names={strategyName} />
      </div>
    </Panel>
  );
}
