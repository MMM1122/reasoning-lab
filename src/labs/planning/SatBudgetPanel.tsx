"use client";
import { useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { useLab } from "@/hooks/useLab";
import { CANCELLED, usePlanJobs } from "@/hooks/usePlanJobs";
import { PROBLEM_LABELS, PROBLEM_SOURCES } from "./problemSources";
import { SAT_SOLVERS, type SatPlanResult, type SatSolver } from "@/lib/algorithms/satplan";
import { Panel } from "@/components/simulation/StatePanel";
import { buttonClass, selectClass } from "@/components/simulation/Controls";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";

const BUDGETS = [100_000, 1_000_000, 10_000_000, 100_000_000];
const COLOR: Record<SatSolver, string> = { dpll: "var(--series-1)", cdcl: "var(--series-2)", "cdcl-watched": "var(--series-3)" };
const DASH: Partial<Record<SatSolver, string>> = { cdcl: "5 3" };
type Outcome = "all" | "cdcl" | "watched" | "none";
type Result = { results: SatPlanResult[]; source: string; budget: number; prediction: Outcome };

const short = (x: number) => (x >= 1e6 ? `${+(x / 1e6).toFixed(1)}M` : x >= 1e3 ? `${+(x / 1e3).toFixed(1)}k` : String(x));

/** Planning as SAT with one budget of literals read: DPLL, CDCL and CDCL with watched literals on the same scale. */
export function SatBudgetPanel() {
  const { t, tb } = useT();
  const lab = useLab("planning");
  const jobs = usePlanJobs();
  const [source, setSource] = useState("gripper3");
  const [budget, setBudget] = useState(1_000_000);
  const [prediction, setPrediction] = useState<Outcome | "">("");
  const [res, setRes] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const running = jobs.busy === "satbudget";
  const names: Record<SatSolver, string> = { dpll: "DPLL", cdcl: t("CDCL (occurrence lists)", "CDCL（出现列表）"), "cdcl-watched": t("CDCL (watched literals)", "CDCL（观察文字）") };
  const run = () => {
    if (!prediction) return;
    setError(null);
    const src = source,
      b = budget,
      pred = prediction;
    jobs.run({ kind: "satbudget", source: PROBLEM_SOURCES[src], maxHorizon: 14, budget: b }).then(
      (r) => r.kind === "satbudget" && setRes({ results: r.results, source: src, budget: b, prediction: pred }),
      (e: Error) => e.message !== CANCELLED && setError(e.message),
    );
  };
  const shown = res && res.source === source && res.budget === budget ? res : null;
  const solved = (r: SatPlanResult) => r.steps !== null;
  const outcome: Outcome | null = shown
    ? (() => {
        const [d, c, w] = shown.results.map(solved);
        if (d && c && w) return "all";
        if (c && w) return "cdcl";
        if (w) return "watched";
        if (!d && !c && !w) return "none";
        return null; // a mixed result the options do not name
      })()
    : null;
  // cumulative literals read after each horizon, one series per solver
  const maxT = shown ? Math.max(...shown.results.map((r) => r.attempts.length)) : 0;
  const data = shown
    ? Array.from({ length: maxT }, (_, T) => {
        const row: Record<string, number | undefined> = { T };
        shown.results.forEach((r) => {
          if (T < r.attempts.length) row[r.solver] = Math.max(1, r.attempts.slice(0, T + 1).reduce((a, x) => a + x.reads, 0));
        });
        return row;
      })
    : [];
  return (
    <Panel title={t("Three SAT solvers, one budget of literals read", "三个 SAT 求解器，同一份读取文字预算")}>
      <div className="space-y-3 text-[13px]" data-satbudget>
        <p className="max-w-3xl text-xs text-muted">
          {t(
            "Decisions are not a fair currency: a CDCL decision comes with conflict analysis, and a DPLL decision with a rescan of the formula. Literals read is closer to the real work, and it is deterministic. Here each solver tries horizons 0, 1, 2, … from one shared budget; when the budget runs out it stops at its next check (so the count can pass the budget by a little), so a solver that is cheaper per horizon reaches deeper. DPLL's count includes the scans it makes to choose a variable and to test for a model; a cleverer DPLL would avoid some of them. CDCL's count includes conflict analysis.",
            "决策数不是公平的货币：一次 CDCL 决策伴随冲突分析，一次 DPLL 决策伴随对公式的重新扫描。读取的文字数更接近真实工作量，而且是确定性的。这里每个求解器都从同一份预算中依次尝试步数 0, 1, 2, …；预算用完就在下一次检查时停止（所以计数可能略超预算），所以每个步数更便宜的求解器能走得更深。DPLL 的计数包括它选择变量和检查模型时的扫描；更聪明的 DPLL 能避免其中一部分。CDCL 的计数包括冲突分析。",
          )}
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 font-mono text-[11px] text-muted">
            {t("Problem", "问题")}
            <select className={selectClass} value={source} onChange={(e) => setSource(e.target.value)} aria-label={t("Budget SAT problem", "预算 SAT 问题")}>
              {Object.keys(PROBLEM_SOURCES).map((k) => (
                <option key={k} value={k}>
                  {tb(PROBLEM_LABELS[k])}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 font-mono text-[11px] text-muted">
            {t("Budget (literals read)", "预算（读取文字数）")}
            <select className={selectClass} value={budget} onChange={(e) => setBudget(Number(e.target.value))} aria-label={t("Literal budget", "文字预算")}>
              {BUDGETS.map((b) => (
                <option key={b} value={b}>
                  {b.toLocaleString()}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="border border-line bg-surface/70 p-3">
          <div className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</div>
          <label className="mt-1 flex flex-wrap items-center gap-2">
            <span>{t("Within this budget, the plan will be found by…", "在这份预算内，能找到规划的是……")}</span>
            <select className={selectClass} value={prediction} onChange={(e) => setPrediction(e.target.value as Outcome)} aria-label={t("Budget prediction", "预算预测")}>
              <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
              <option value="all">{t("all three", "三个都能")}</option>
              <option value="cdcl">{t("both CDCL solvers, not DPLL", "两个 CDCL，DPLL 不能")}</option>
              <option value="watched">{t("only CDCL with watched literals", "只有观察文字的 CDCL")}</option>
              <option value="none">{t("none of them", "都不能")}</option>
            </select>
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button className={buttonClass} onClick={run} disabled={running || !prediction}>
            {running ? t("Solving…", "求解中…") : t("▶ Run 3 solvers on one budget", "▶ 用同一预算运行 3 个求解器")}
          </button>
          {running && (
            <button className={buttonClass} onClick={jobs.cancel}>
              {t("■ Stop", "■ 停止")}
            </button>
          )}
        </div>
        {error && <p className="text-err">{error}</p>}
        {shown && (
          <div className="space-y-2" data-satbudget-result>
            {outcome && (
              <p className={shown.prediction === outcome ? "text-solution" : "text-warn"} data-satbudget-verdict={outcome}>
                {t(
                  `Found by: ${shown.results.filter(solved).map((r) => names[r.solver]).join(", ") || "none"}${shown.prediction === outcome ? " — as you predicted." : " — not what you predicted."} The order rarely changes between problems; what changes is how much budget each needs, which grows fastest for DPLL on the unsatisfiable horizons just below the answer.`,
                  `找到规划的是：${shown.results.filter(solved).map((r) => names[r.solver]).join("、") || "无"}${shown.prediction === outcome ? "——与你的预测一致。" : "——与你的预测不同。"}不同问题之间的排序很少改变；改变的是各自需要多少预算，而 DPLL 在紧挨答案之下的不可满足步数上增长最快。`,
                )}
              </p>
            )}
            <div className="overflow-x-auto">
              <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Solvers on one budget", "同一预算下的求解器")}>
                <thead>
                  <tr className="border-b border-line text-left text-muted">
                    <th className="px-2 py-1 font-normal">{t("solver", "求解器")}</th>
                    <th className="px-2 py-1 font-normal">{t("plan found", "找到规划")}</th>
                    <th className="px-2 py-1 font-normal">{t("deepest horizon refuted", "驳倒的最深步数")}</th>
                    <th className="px-2 py-1 font-normal">{t("literals read", "读取文字")}</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.results.map((r) => {
                    const refuted = r.attempts.filter((a) => !a.sat && !a.capped).map((a) => a.horizon);
                    return (
                      <tr key={r.solver} className="border-b border-line/40" data-satbudget-row={r.solver} data-solved={solved(r) ? "1" : "0"} data-reads={r.reads}>
                        <td className="px-2 py-0.5">
                          <span className="mr-1.5 inline-block h-2 w-3 align-middle" style={{ background: COLOR[r.solver] }} aria-hidden />
                          {names[r.solver]}
                        </td>
                        <td className="px-2 py-0.5">{r.steps ? t(`T = ${r.steps.length}`, `T = ${r.steps.length}`) : t("budget ran out", "预算用完")}</td>
                        <td className="px-2 py-0.5">{refuted.length ? Math.max(...refuted) : "—"}</td>
                        <td className="px-2 py-0.5">{r.reads.toLocaleString()}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="h-60 w-full">
              <ResponsiveContainer>
                <LineChart data={data} margin={{ top: 8, right: 12, bottom: 14, left: 4 }} title={t("Literals read against the horizon", "读取文字数随步数变化")} desc={t("Literals read so far at each horizon, one line per solver, on a log scale, with the budget marked." + CHART_KEYS.en, "截至每个步数的累计读取文字数，每个求解器一条线，对数刻度，并标出预算。" + CHART_KEYS.zh)}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} />
                  <XAxis dataKey="T" type="number" domain={[0, "dataMax"]} allowDecimals={false} stroke="var(--muted)" fontSize={11} label={{ value: t("horizon T", "步数 T"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
                  <YAxis scale="log" domain={[1, "auto"]} allowDataOverflow stroke="var(--muted)" fontSize={11} tickFormatter={short} label={{ value: t("literals read so far", "累计读取文字"), angle: -90, position: "insideLeft", fill: "var(--muted)", fontSize: 11, dy: 50 }} />
                  <Tooltip {...tooltipStyle} labelFormatter={(l) => `T = ${l}`} formatter={(v) => (typeof v === "number" ? v.toLocaleString() : String(v))} />
                  <Legend verticalAlign="top" itemSorter={null} wrapperStyle={{ fontSize: 11, paddingBottom: 6 }} formatter={(value) => <span style={{ color: "var(--text)" }}>{value}</span>} />
                  <ReferenceLine y={shown.budget} stroke="var(--muted)" strokeDasharray="4 4" label={{ value: t("budget", "预算"), position: "insideTopLeft", fill: "var(--muted)", fontSize: 11 }} />
                  {SAT_SOLVERS.map((sv) => (
                    <Line key={sv} dataKey={sv} name={names[sv]} stroke={COLOR[sv]} strokeWidth={2} strokeDasharray={DASH[sv]} dot={{ r: 4, strokeWidth: 2, stroke: "var(--surface)", fill: COLOR[sv] }} activeDot={{ r: 6 }} connectNulls={false} isAnimationActive={false} />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
            <button
              className={buttonClass}
              onClick={() =>
                lab.save(
                  `Planning · SAT solvers on one budget · ${shown.source} · ${shown.budget.toLocaleString()} literals`,
                  { experiment: "sat-budget", problem: shown.source, budget: shown.budget },
                  shown.results.map((r) => `${r.solver}: ${r.steps ? `plan at T = ${r.steps.length}` : "budget ran out"}, ${r.reads} literals read`).join("; "),
                  shown.results.flatMap((r) => r.attempts.map((a) => ({ solver: r.solver, horizon: a.horizon, satisfiable: a.sat, stopped: a.capped, reads: a.reads, decisions: a.decisions, conflicts: a.conflicts }))),
                )
              }
            >
              {t("Save to notebook", "保存到笔记本")}
            </button>
          </div>
        )}
      </div>
    </Panel>
  );
}
