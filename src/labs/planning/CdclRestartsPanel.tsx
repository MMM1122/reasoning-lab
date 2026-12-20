"use client";
import { useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { useLab } from "@/hooks/useLab";
import { CANCELLED, usePlanJobs } from "@/hooks/usePlanJobs";
import { PROBLEM_LABELS, PROBLEM_SOURCES } from "./problemSources";
import { CDCL_VARIANTS, type CdclBatchRow, type CdclVariant, type CdclVariantRow } from "@/lib/algorithms/sat";
import type { CdclInstance } from "@/lib/simulation/planJobs";
import { Panel, Slider } from "@/components/simulation/StatePanel";
import { buttonClass, selectClass } from "@/components/simulation/Controls";
import { toCSV, round } from "@/lib/statistics/stats";
import { download } from "@/lib/persistence/download";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";

/** Colour follows the variant, whichever are shown. */
const COLOR: Record<CdclVariant, string> = { plain: "var(--series-1)", restarts: "var(--series-2)", deletion: "var(--series-3)", both: "var(--series-4)" };
const DASH: Partial<Record<CdclVariant, string>> = { deletion: "5 3", both: "1 3" };
const RATIO = 4.26;
const SEEDS = Array.from({ length: 30 }, (_, i) => i + 1);

type Single = { rows: CdclVariantRow[]; vars: number; clauses: number; ms: number; key: string; prediction: string; watched: boolean };
type Batch = { rows: CdclBatchRow[]; n: number; ms: number; watched: boolean };

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

/** CDCL with Luby restarts and clause deletion: conflicts against learned clauses held, on one formula or 30. */
export function CdclRestartsPanel() {
  const { t, tb } = useT();
  const lab = useLab("planning");
  const jobs = usePlanJobs();
  const [kind, setKind] = useState<"random" | "planning">("random");
  const [n, setN] = useState(120);
  const [seed, setSeed] = useState(1);
  const [source, setSource] = useState("gripper3");
  const [horizon, setHorizon] = useState(6);
  const [prediction, setPrediction] = useState("");
  const [watched, setWatched] = useState(false);
  const [single, setSingle] = useState<Single | null>(null);
  const [batch, setBatch] = useState<Batch | null>(null);
  const [error, setError] = useState<string | null>(null);
  const names: Record<CdclVariant, string> = {
    plain: t("plain CDCL", "普通 CDCL"),
    restarts: t("+ restarts", "+ 重启"),
    deletion: t("+ clause deletion", "+ 子句删除"),
    both: t("+ restarts + deletion", "+ 重启 + 删除"),
  };
  const key = (kind === "random" ? `r:${n}:${seed}` : `p:${source}:${horizon}`) + (watched ? ":w" : ":o");
  const instance: CdclInstance = kind === "random" ? { random: { n, ratio: RATIO, seed } } : { source: PROBLEM_SOURCES[source], horizon };
  const run = () => {
    setError(null);
    const k = key;
    const pred = prediction;
    const w = watched;
    jobs.run({ kind: "cdcl", instance, watched: w }).then(
      (r) => r.kind === "cdcl" && setSingle({ rows: r.rows, vars: r.vars, clauses: r.clauses, ms: r.ms, key: k, prediction: pred, watched: w }),
      (e: Error) => e.message !== CANCELLED && setError(e.message),
    );
  };
  const runBatch = () => {
    setError(null);
    const nn = n,
      w = watched;
    jobs.run({ kind: "cdclbatch", n: nn, ratio: RATIO, seeds: SEEDS, watched: w }).then(
      (r) => r.kind === "cdclbatch" && setBatch({ rows: r.rows, n: nn, ms: r.ms, watched: w }),
      (e: Error) => e.message !== CANCELLED && setError(e.message),
    );
  };
  const running = jobs.busy === "cdcl" || jobs.busy === "cdclbatch";
  const shown = single && single.key === key ? single : null;
  const plain = shown?.rows.find((r) => r.variant === "plain");
  const restarts = shown?.rows.find((r) => r.variant === "restarts");
  const outcome = plain && restarts ? (Math.abs(restarts.conflicts - plain.conflicts) <= 0.05 * plain.conflicts ? "same" : restarts.conflicts < plain.conflicts ? "fewer" : "more") : null;
  const batchSummary = batch
    ? CDCL_VARIANTS.map((v) => ({
        variant: v,
        mean: batch.rows.reduce((a, r) => a + r.conflicts[v], 0) / batch.rows.length,
        median: median(batch.rows.map((r) => r.conflicts[v])),
        wins: batch.rows.filter((r) => r.conflicts[v] < r.conflicts.plain).length,
        losses: batch.rows.filter((r) => r.conflicts[v] > r.conflicts.plain).length,
        live: batch.rows.reduce((a, r) => a + r.live[v], 0) / batch.rows.length,
        reads: batch.rows.reduce((a, r) => a + r.reads[v], 0) / batch.rows.length,
      }))
    : null;
  return (
    <Panel title={t("CDCL restarts and clause deletion · what to forget, and when", "CDCL 重启与子句删除 · 忘记什么、何时忘记")}>
      <div className="space-y-3 text-[13px]" data-cdclrs>
        <p className="max-w-3xl text-xs text-muted">
          {t(
            "Two habits of practical CDCL solvers. A restart undoes every decision but keeps every learned clause, so the solver can start again from the top with what it has learned; here restarts happen after 32·luby(k) conflicts, where luby is 1, 1, 2, 1, 1, 2, 4, 1, 1, 2, … Clause deletion keeps the memory bounded: when the learned clauses outnumber a limit, the less active half is dropped (never two-literal clauses, and never a clause that is the reason for a current assignment), and the limit grows by 10%. Every learned clause is implied by the input, so neither habit can change the answer, only how long it takes and how much is held. Both are measured in literals read by unit propagation, the solver's real inner loop: with occurrence lists, making p true examines every clause containing ¬p; with two watched literals, a clause is examined only when one of its two watched literals becomes false, and the watches need no repair on backtracking.",
            "实用 CDCL 求解器的两个习惯。重启撤销所有决策但保留所有学到的子句，让求解器带着已学到的东西从头再来；这里在 32·luby(k) 次冲突后重启，luby 序列为 1, 1, 2, 1, 1, 2, 4, 1, 1, 2, …。子句删除让内存有界：当学到的子句超过上限时，丢掉不活跃的一半（从不删除两文字子句，也不删除当前赋值的原因子句），上限再增长 10%。每个学到的子句都被输入蕴含，所以两个习惯都不会改变答案，只改变所需时间和保存的子句数。两者都用单元传播读取的文字数来衡量，这才是求解器真正的内循环：用出现列表时，让 p 为真要检查每个含 ¬p 的子句；用双观察文字（two watched literals）时，只有子句的两个被观察文字之一变假时才检查它，回溯时观察也不需要修复。",
          )}
        </p>
        <div className="flex flex-wrap items-end gap-4">
          <label className="flex flex-col gap-1 font-mono text-[11px] text-muted">
            {t("Formula", "公式")}
            <select className={selectClass} value={kind} onChange={(e) => setKind(e.target.value as "random" | "planning")} aria-label={t("CDCL formula", "CDCL 公式")}>
              <option value="random">{t("random 3-SAT, clauses = 4.26 × variables", "随机 3-SAT，子句数 = 4.26 × 变量数")}</option>
              <option value="planning">{t("a planning problem at one horizon", "某一步数下的规划问题")}</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 font-mono text-[11px] text-muted">
            {t("Unit propagation", "单元传播")}
            <select className={selectClass} value={watched ? "watched" : "occurrence"} onChange={(e) => setWatched(e.target.value === "watched")} aria-label={t("Propagation scheme", "传播方式")}>
              <option value="occurrence">{t("occurrence lists (every clause with ¬p)", "出现列表（所有含 ¬p 的子句）")}</option>
              <option value="watched">{t("two watched literals", "双观察文字")}</option>
            </select>
          </label>
          {kind === "random" ? (
            <>
              <div className="w-44">
                <Slider label={t("variables (restarts)", "变量数（重启）")} value={n} min={60} max={140} step={10} onChange={setN} />
              </div>
              <div className="w-36">
                <Slider label={t("seed (restarts)", "种子（重启）")} value={seed} min={1} max={30} onChange={setSeed} />
              </div>
            </>
          ) : (
            <>
              <label className="flex flex-col gap-1 font-mono text-[11px] text-muted">
                {t("Problem", "问题")}
                <select className={selectClass} value={source} onChange={(e) => setSource(e.target.value)} aria-label={t("CDCL planning problem", "CDCL 规划问题")}>
                  {Object.keys(PROBLEM_SOURCES).map((k) => (
                    <option key={k} value={k}>
                      {tb(PROBLEM_LABELS[k])}
                    </option>
                  ))}
                </select>
              </label>
              <div className="w-36">
                <Slider label={t("horizon T (restarts)", "步数 T（重启）")} value={horizon} min={1} max={12} onChange={setHorizon} />
              </div>
            </>
          )}
        </div>
        <div className="border border-line bg-surface/70 p-3">
          <div className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</div>
          <label className="mt-1 flex flex-wrap items-center gap-2">
            <span>{t("Restarting throws away every decision. On this formula, compared with plain CDCL, restarts will need…", "重启会丢掉所有决策。在这个公式上，与普通 CDCL 相比，加上重启需要的冲突数会……")}</span>
            <select className={selectClass} value={prediction} onChange={(e) => setPrediction(e.target.value)} aria-label={t("Restart prediction", "重启预测")}>
              <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
              <option value="fewer">{t("fewer conflicts", "更少的冲突")}</option>
              <option value="same">{t("about the same (within 5%)", "差不多（相差 5% 以内）")}</option>
              <option value="more">{t("more conflicts", "更多的冲突")}</option>
            </select>
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button className={buttonClass} onClick={run} disabled={running || !prediction}>
            {jobs.busy === "cdcl" ? t("Solving…", "求解中…") : t("▶ Solve with 4 variants", "▶ 用 4 种变体求解")}
          </button>
          {kind === "random" && (
            <button className={buttonClass} onClick={runBatch} disabled={running}>
              {jobs.busy === "cdclbatch" ? t("Running…", "运行中…") : t(`▶ Batch: 30 random formulas, ${n} variables`, `▶ 批量：30 个随机公式，${n} 个变量`)}
            </button>
          )}
          {running && (
            <button className={buttonClass} onClick={jobs.cancel}>
              {t("■ Stop", "■ 停止")}
            </button>
          )}
        </div>
        {running && jobs.progress && jobs.busy === "cdclbatch" && (
          <p className="font-mono text-[11px] text-muted" aria-live="polite">
            {t(`${jobs.progress.done} of ${jobs.progress.total} formulas…`, `${jobs.progress.done} / ${jobs.progress.total} 个公式…`)}
          </p>
        )}
        {error && <p className="text-err">{error}</p>}
        {shown && plain && restarts && (
          <div className="space-y-2" data-cdclrs-result>
            <p className="font-mono text-[11px] text-muted">
              {t(`${shown.vars} variables, ${shown.clauses} clauses: ${plain.sat ? "satisfiable" : "unsatisfiable"} (all four agree). Propagation: ${shown.watched ? "two watched literals" : "occurrence lists"}.`, `${shown.vars} 个变量、${shown.clauses} 个子句：${plain.sat ? "可满足" : "不可满足"}（四种变体一致）。传播方式：${shown.watched ? "双观察文字" : "出现列表"}。`)}
            </p>
            {shown.prediction && outcome && (
              <p className={shown.prediction === outcome ? "text-solution" : "text-warn"} data-cdclrs-verdict={outcome}>
                {t(
                  `Here plain CDCL needed ${plain.conflicts} conflicts and restarts ${restarts.conflicts}, so restarts needed ${outcome === "same" ? "about the same" : outcome} (you predicted ${shown.prediction === "same" ? "about the same" : shown.prediction}). There is no general answer: a restart discards a possibly good partial assignment, but the learned clauses and the activity scores survive, so the solver usually redescends quickly into a different part of the space and escapes an early bad decision. Try other seeds, or the batch, before drawing a conclusion.`,
                  `这里普通 CDCL 需要 ${plain.conflicts} 次冲突，加上重启需要 ${restarts.conflicts} 次，所以重启${outcome === "same" ? "差不多" : outcome === "fewer" ? "更少" : "更多"}（你预测的是${shown.prediction === "same" ? "差不多" : shown.prediction === "fewer" ? "更少" : "更多"}）。没有通用答案：重启会丢掉可能不错的部分赋值，但学到的子句和活跃度分数都保留，所以求解器通常能快速重新深入空间的另一部分，摆脱早期的坏决策。下结论前试试其他种子或批量实验。`,
                )}
              </p>
            )}
            <div className="h-64 w-full">
              <ResponsiveContainer>
                <LineChart margin={{ top: 8, right: 12, bottom: 14, left: 4 }} title={t("Learned clauses held against conflicts", "保存的学习子句数随冲突数变化")} desc={t("Learned clauses held after each conflict, one line per variant." + CHART_KEYS.en, "每次冲突后保存的学习子句数，每种变体一条线。" + CHART_KEYS.zh)}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} />
                  <XAxis dataKey="conflicts" type="number" domain={[0, "dataMax"]} allowDecimals={false} stroke="var(--muted)" fontSize={11} label={{ value: t("conflicts", "冲突数"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
                  <YAxis stroke="var(--muted)" fontSize={11} allowDecimals={false} label={{ value: t("learned clauses held", "保存的学习子句"), angle: -90, position: "insideLeft", fill: "var(--muted)", fontSize: 11, dy: 50 }} />
                  <Tooltip {...tooltipStyle} labelFormatter={(l) => t(`after ${l} conflicts`, `${l} 次冲突后`)} />
                  <Legend verticalAlign="top" itemSorter={null} wrapperStyle={{ fontSize: 11, paddingBottom: 6 }} formatter={(value) => <span style={{ color: "var(--text)" }}>{value}</span>} />
                  {shown.rows.map((r) => (
                    <Line key={r.variant} data={r.history} dataKey="learnedLive" name={names[r.variant]} stroke={COLOR[r.variant]} strokeWidth={2} strokeDasharray={DASH[r.variant]} dot={false} activeDot={{ r: 5 }} isAnimationActive={false} />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse font-mono text-[12px]">
                <thead>
                  <tr className="border-b border-line text-left text-muted">
                    <th className="py-1 pr-3 font-normal">{t("variant", "变体")}</th>
                    <th className="py-1 pr-3 font-normal">{t("conflicts", "冲突")}</th>
                    <th className="py-1 pr-3 font-normal">{t("decisions", "决策")}</th>
                    <th className="py-1 pr-3 font-normal">{t("learned", "学到")}</th>
                    <th className="py-1 pr-3 font-normal">{t("deleted", "删除")}</th>
                    <th className="py-1 pr-3 font-normal">{t("held at the end", "最终保存")}</th>
                    <th className="py-1 pr-3 font-normal">{t("restarts", "重启")}</th>
                    <th className="py-1 pr-3 font-normal">{t("literals read", "读取文字")}</th>
                    <th className="py-1 pr-3 font-normal">{t("read per conflict", "每次冲突读取")}</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.rows.map((r) => (
                    <tr key={r.variant} className="border-b border-line/60" data-cdclrs-row={r.variant} data-conflicts={r.conflicts}>
                      <td className="py-1 pr-3">
                        <span className="mr-1.5 inline-block h-2 w-3 align-middle" style={{ background: COLOR[r.variant] }} aria-hidden />
                        {names[r.variant]}
                      </td>
                      <td className="py-1 pr-3">{r.capped ? "≥" : ""}{r.conflicts}</td>
                      <td className="py-1 pr-3">{r.decisions}</td>
                      <td className="py-1 pr-3">{r.learned}</td>
                      <td className="py-1 pr-3">{r.deleted}</td>
                      <td className="py-1 pr-3">{r.live}</td>
                      <td className="py-1 pr-3">{r.restarts}</td>
                      <td className="py-1 pr-3" data-cdclrs-reads>{r.reads.toLocaleString()}</td>
                      <td className="py-1 pr-3">{r.conflicts ? Math.round(r.reads / r.conflicts).toLocaleString() : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                className={buttonClass}
                onClick={() =>
                  lab.save(
                    `Planning · CDCL restarts and deletion · ${kind === "random" ? `3-SAT n=${n} seed ${seed}` : `${source} T=${horizon}`}`,
                    { experiment: "cdcl-restarts", instance, watched: shown.watched },
                    `Conflicts: ${shown.rows.map((r) => `${r.variant} ${r.conflicts}`).join(", ")}. Learned clauses held at the end: ${shown.rows.map((r) => `${r.variant} ${r.live}`).join(", ")}.`,
                    shown.rows.map(({ history: _h, ...r }) => r),
                  )
                }
              >
                {t("Save to notebook", "保存到笔记本")}
              </button>
            </div>
          </div>
        )}
        {batch && batchSummary && (
          <div className="space-y-2" data-cdclrs-batch>
            <p className="font-mono text-[11px] text-muted">
              {t(
                `30 random formulas with ${batch.n} variables and ${Math.round(RATIO * batch.n)} clauses (${batch.rows.filter((r) => r.sat).length} satisfiable). "Fewer" and "more" count formulas on which the variant needed fewer or more conflicts than plain CDCL.`,
                `30 个随机公式，${batch.n} 个变量、${Math.round(RATIO * batch.n)} 个子句（${batch.rows.filter((r) => r.sat).length} 个可满足）。“更少”和“更多”统计该变体比普通 CDCL 需要更少或更多冲突的公式数。`,
              )}
            </p>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse font-mono text-[12px]">
                <thead>
                  <tr className="border-b border-line text-left text-muted">
                    <th className="py-1 pr-3 font-normal">{t("variant", "变体")}</th>
                    <th className="py-1 pr-3 font-normal">{t("mean conflicts", "平均冲突")}</th>
                    <th className="py-1 pr-3 font-normal">{t("median", "中位数")}</th>
                    <th className="py-1 pr-3 font-normal">{t("fewer / more than plain", "少于 / 多于普通")}</th>
                    <th className="py-1 pr-3 font-normal">{t("mean held at the end", "平均最终保存")}</th>
                    <th className="py-1 pr-3 font-normal">{t("mean literals read", "平均读取文字")}</th>
                  </tr>
                </thead>
                <tbody>
                  {batchSummary.map((s) => (
                    <tr key={s.variant} className="border-b border-line/60" data-cdclrs-batch-row={s.variant} data-mean={round(s.mean, 1)}>
                      <td className="py-1 pr-3">{names[s.variant]}</td>
                      <td className="py-1 pr-3">{round(s.mean, 1)}</td>
                      <td className="py-1 pr-3">{s.median}</td>
                      <td className="py-1 pr-3">{s.variant === "plain" ? "—" : `${s.wins} / ${s.losses}`}</td>
                      <td className="py-1 pr-3">{round(s.live, 1)}</td>
                      <td className="py-1 pr-3">{Math.round(s.reads).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="max-w-3xl text-xs text-muted">
              {t(
                "Read the mean and the counts together: a variant can win on most formulas and still lose on average because of a few long runs, or the other way round. Clause deletion is not meant to save conflicts; it is meant to hold far fewer clauses for a similar number of conflicts, which makes each propagation cheaper: compare the literals read.",
                "把平均值和计数放在一起看：一个变体可能在多数公式上获胜，却因为少数长运行而平均更差，反之亦然。子句删除的目的不是减少冲突，而是在冲突数相近时保存少得多的子句，这让每次传播更便宜：比较读取的文字数。",
              )}
            </p>
            <button className={buttonClass} onClick={() => download(`cdcl-restarts-n${batch.n}${batch.watched ? "-watched" : ""}.csv`, toCSV(batch.rows.map((r) => ({ seed: r.seed, satisfiable: r.sat, ...Object.fromEntries(CDCL_VARIANTS.flatMap((v) => [[`conflicts_${v}`, r.conflicts[v]], [`held_${v}`, r.live[v]], [`reads_${v}`, r.reads[v]]])) }))), "text/csv")}>
              {t("Export CSV", "导出 CSV")}
            </button>
          </div>
        )}
      </div>
    </Panel>
  );
}
