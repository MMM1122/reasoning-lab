"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { useLab } from "@/hooks/useLab";
import { CANCELLED, usePlanJobs } from "@/hooks/usePlanJobs";
import { PROBLEM_LABELS, PROBLEM_SOURCES } from "./problemSources";
import type { SatPlanResult } from "@/lib/algorithms/satplan";
import { Metric, Panel } from "@/components/simulation/StatePanel";
import { buttonClass, selectClass } from "@/components/simulation/Controls";

const SOURCES = PROBLEM_SOURCES;

const sum = (r: SatPlanResult, k: "decisions" | "conflicts") => r.attempts.reduce((a, x) => a + x[k], 0);

type Result = { r: SatPlanResult; bfs: number | null; ms: number; source: string; prediction: string; cdcl?: SatPlanResult; cdclMs?: number };

/** Planning as satisfiability: grow the horizon, encode, run DPLL, decode the first model into parallel steps. */
export function SatPlanPanel() {
  const { t, tb } = useT();
  const lab = useLab("planning");
  const jobs = usePlanJobs();
  const [source, setSource] = useState("delivery");
  const [prediction, setPrediction] = useState("");
  const [compare, setCompare] = useState(true);
  const [res, setRes] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const running = jobs.busy === "satplan";
  const label = Object.fromEntries(Object.entries(PROBLEM_LABELS).map(([k, v]) => [k, tb(v)]));
  const run = () => {
    setError(null);
    const src = source;
    const pred = prediction;
    jobs.run({ kind: "satplan", source: SOURCES[src], maxHorizon: 14, compare }).then(
      (r) => r.kind === "satplan" && setRes({ r: r.result, bfs: r.bfsLength, ms: r.ms, source: src, prediction: pred, cdcl: r.cdcl, cdclMs: r.cdclMs }),
      (e: Error) => e.message !== CANCELLED && setError(e.message),
    );
  };
  const shown = res && res.source === source ? res : null;
  const first = shown?.r.attempts.find((a) => a.sat);
  return (
    <Panel title={t("Planning as satisfiability · the logic lab meets the planning lab", "规划即可满足性 · 逻辑实验室遇见规划实验室")}>
      <div className="space-y-3 text-[13px]" data-satplan>
        <p className="max-w-3xl text-xs text-muted">
          {t(
            "Ask a different question: is there a plan of at most T steps? Give every fact a variable for each time 0..T and every action one for each step, then write clauses: the initial state holds at time 0, the goals at time T, an action implies its preconditions before and its effects after, nothing changes unless an action changes it (frame axioms), and two actions that interfere cannot share a step. Each model of the formula is a plan. DPLL (unit propagation, then a decision, then backtracking on a conflict) answers the question for T = 0, 1, 2, … and the first satisfiable T gives the plan. A step may hold several independent actions, so T counts parallel steps, like GraphPlan's levels. With clause learning (CDCL), every conflict is analysed into a new clause saying which earlier choices cannot hold together, and the search jumps back to the oldest choice involved instead of the latest one.",
            "换一个问题：是否存在至多 T 步的规划？为每个事实在每个时刻 0..T 设一个变量，为每个动作在每一步设一个变量，然后写子句：初始状态在时刻 0 成立，目标在时刻 T 成立，动作蕴含其之前的前提条件和之后的效果，除非有动作改变否则什么都不变（框架公理），互相干扰的两个动作不能在同一步。公式的每个模型都是一个规划。DPLL（单元传播、决策、遇冲突回溯）依次回答 T = 0, 1, 2, … 的问题，第一个可满足的 T 给出规划。一步可以包含多个独立动作，所以 T 计的是并行步数，就像 GraphPlan 的层。使用子句学习（CDCL）时，每次冲突都会被分析成一个新子句，说明哪些较早的选择不能同时成立，搜索也会跳回到涉及的最早选择，而不是最近的一个。",
          )}
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 font-mono text-[11px] text-muted">
            {t("Problem", "问题")}
            <select className={selectClass} value={source} onChange={(e) => setSource(e.target.value)} aria-label={t("SAT problem", "SAT 问题")}>
              {Object.keys(SOURCES).map((k) => (
                <option key={k} value={k}>
                  {label[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-[12px]">
            <input type="checkbox" checked={compare} onChange={(e) => setCompare(e.target.checked)} />
            {t("Also solve with clause learning (CDCL)", "同时用子句学习（CDCL）求解")}
          </label>
        </div>
        <div className="border border-line bg-surface/70 p-3">
          <div className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Prediction", "预测")}</div>
          <label className="mt-1 flex flex-wrap items-center gap-2">
            <span>{t("Compared with BFS's plan length, the first satisfiable horizon will be…", "与 BFS 的规划长度相比，第一个可满足的步数会……")}</span>
            <select className={selectClass} value={prediction} onChange={(e) => setPrediction(e.target.value)} aria-label={t("SAT prediction", "SAT 预测")}>
              <option value="">{t("— choose before running —", "— 运行前先选择 —")}</option>
              <option value="equal">{t("always equal", "总是相等")}</option>
              <option value="le">{t("never larger, sometimes smaller", "从不更大，有时更小")}</option>
              <option value="ge">{t("never smaller, sometimes larger", "从不更小，有时更大")}</option>
            </select>
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button className={buttonClass} onClick={run} disabled={running || !prediction}>
            {running ? t("Solving…", "求解中…") : t("▶ Encode and solve, horizon 0, 1, 2, …", "▶ 编码并求解，步数 0, 1, 2, …")}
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
                  `Planning · as satisfiability · ${label[shown.source]}`,
                  { experiment: "satplan", problem: shown.source },
                  shown.r.steps ? `First satisfiable horizon ${shown.r.steps.length}; ${shown.r.plan!.length} actions; BFS plan ${shown.bfs ?? "—"} actions.` : "No plan found within the horizons tried.",
                  shown.r.attempts.map((a, i) => {
                    const c = shown.cdcl?.attempts[i];
                    return { horizon: a.horizon, vars: a.vars, clauses: a.clauses, satisfiable: a.sat, decisions: a.decisions, conflicts: a.conflicts, ms: Math.round(a.ms), ...(c ? { cdclDecisions: c.decisions, cdclConflicts: c.conflicts, cdclLearned: c.learned ?? 0, cdclLongJumps: c.longJumps ?? 0, cdclMs: Math.round(c.ms) } : {}) };
                  }),
                )
              }
            >
              {t("Save to notebook", "保存到笔记本")}
            </button>
          )}
        </div>
        {running && jobs.progress && (
          <p className="font-mono text-[11px] text-muted" aria-live="polite">
            {t(`horizon ${jobs.progress.done - 1} done…`, `已完成步数 ${jobs.progress.done - 1}…`)}
          </p>
        )}
        {error && <p className="text-err">{error}</p>}
        {shown && (
          <div className="space-y-2" data-satplan-result>
            {shown.prediction && first && shown.bfs !== null && (
              <p className={shown.prediction === "le" ? "text-solution" : "text-warn"} data-satplan-verdict>
                {t(
                  `Here the first satisfiable horizon is ${first.horizon} and BFS needs ${shown.bfs} actions. In general it is never larger, because a sequential plan is also a plan of one action per step, and it is smaller whenever independent actions can share a step. The right answer is “never larger, sometimes smaller”.`,
                  `这里第一个可满足的步数是 ${first.horizon}，BFS 需要 ${shown.bfs} 个动作。一般来说它从不更大，因为顺序规划也是每步一个动作的规划；只要独立动作能共享一步，它就更小。正确答案是“从不更大，有时更小”。`,
                )}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Metric label={t("parallel steps", "并行步数")} value={shown.r.steps ? shown.r.steps.length : "—"} tone="accent" />
              <Metric label={t("actions", "动作")} value={shown.r.plan ? shown.r.plan.length : "—"} />
              <Metric label={t("BFS plan", "BFS 规划")} value={shown.bfs ?? "—"} />
              <Metric label={t("plan replays", "规划重放")} value={shown.r.valid ? t("valid", "有效") : "—"} tone={shown.r.valid ? "accent" : "warn"} />
              <Metric label={t("time (this device)", "耗时（本设备）")} value={`${Math.round(shown.ms)} ms`} />
              {shown.cdcl && (
                <>
                  <Metric label={t("DPLL decisions, all horizons", "DPLL 决策（所有步数）")} value={sum(shown.r, "decisions").toLocaleString()} />
                  <Metric label={t("CDCL decisions, all horizons", "CDCL 决策（所有步数）")} value={sum(shown.cdcl, "decisions").toLocaleString()} tone="accent" />
                  <Metric label={t("CDCL time", "CDCL 耗时")} value={`${Math.round(shown.cdclMs ?? 0)} ms`} />
                </>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse font-mono text-[11.5px]" aria-label={t("Horizons tried", "尝试过的步数")}>
                <thead>
                  <tr className="border-b border-line text-left text-muted">
                    <th className="px-2 py-1 font-normal">T</th>
                    <th className="px-2 py-1 font-normal">{t("variables", "变量")}</th>
                    <th className="px-2 py-1 font-normal">{t("clauses", "子句")}</th>
                    <th className="px-2 py-1 font-normal">{t("result", "结果")}</th>
                    <th className="px-2 py-1 font-normal">{t("decisions", "决策")}</th>
                    <th className="px-2 py-1 font-normal">{t("conflicts", "冲突")}</th>
                    <th className="px-2 py-1 font-normal">ms</th>
                    {shown.cdcl && (
                      <>
                        <th className="px-2 py-1 font-normal">{t("CDCL decisions", "CDCL 决策")}</th>
                        <th className="px-2 py-1 font-normal">{t("CDCL conflicts", "CDCL 冲突")}</th>
                        <th className="px-2 py-1 font-normal">{t("learned", "学到的子句")}</th>
                        <th className="px-2 py-1 font-normal">{t("long backjumps", "长回跳")}</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {shown.r.attempts.map((a) => (
                    <tr key={a.horizon} className={`border-b border-line/40 ${a.sat ? "text-accent" : ""}`} data-satplan-horizon={a.horizon}>
                      <td className="px-2 py-0.5">{a.horizon}</td>
                      <td className="px-2 py-0.5">{a.vars.toLocaleString()}</td>
                      <td className="px-2 py-0.5">{a.clauses.toLocaleString()}</td>
                      <td className="px-2 py-0.5">{a.capped ? t("stopped", "已停止") : a.sat ? t("satisfiable", "可满足") : t("unsatisfiable", "不可满足")}</td>
                      <td className="px-2 py-0.5">{a.decisions.toLocaleString()}</td>
                      <td className="px-2 py-0.5">{a.conflicts.toLocaleString()}</td>
                      <td className="px-2 py-0.5 text-muted">{Math.round(a.ms)}</td>
                      {shown.cdcl &&
                        (() => {
                          const c = shown.cdcl.attempts.find((x) => x.horizon === a.horizon);
                          return c ? (
                            <>
                              <td className="px-2 py-0.5" data-cdcl-decisions>
                                {c.decisions.toLocaleString()}
                              </td>
                              <td className="px-2 py-0.5">{c.conflicts.toLocaleString()}</td>
                              <td className="px-2 py-0.5">{(c.learned ?? 0).toLocaleString()}</td>
                              <td className="px-2 py-0.5">{(c.longJumps ?? 0).toLocaleString()}</td>
                            </>
                          ) : (
                            <td colSpan={4} />
                          );
                        })()}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {shown.r.counts && (
              <p className="font-mono text-[11px] text-muted">
                {t(
                  `Clauses at the last horizon: initial state ${shown.r.counts.init}, goal ${shown.r.counts.goal}, preconditions ${shown.r.counts.pre}, effects ${shown.r.counts.effects}, frame axioms ${shown.r.counts.frame}, interference ${shown.r.counts.exclusion}.`,
                  `最后一个步数的子句：初始状态 ${shown.r.counts.init}，目标 ${shown.r.counts.goal}，前提条件 ${shown.r.counts.pre}，效果 ${shown.r.counts.effects}，框架公理 ${shown.r.counts.frame}，干扰 ${shown.r.counts.exclusion}。`,
                )}
              </p>
            )}
            {shown.cdcl && shown.cdcl.learnedExamples.length > 0 && (
              <div className="space-y-1" data-cdcl-learned>
                <div className="font-mono text-[11px] text-muted">
                  {t(
                    `What CDCL learned at the hardest unsatisfiable horizon (T = ${shown.cdcl.learnedExamples[0].horizon}): each line is a combination that cannot happen in any plan of that length. Plain DPLL rediscovers such facts on every branch; CDCL writes each down once as a clause.`,
                    `CDCL 在最难的不可满足步数（T = ${shown.cdcl.learnedExamples[0].horizon}）学到的内容：每一行是在该长度的任何规划中都不可能同时出现的组合。普通 DPLL 在每条分支上都要重新发现这些事实；CDCL 把每个只写成一次子句。`,
                  )}
                </div>
                <ul className="list-disc pl-6 font-mono text-[11.5px]">
                  {shown.cdcl.learnedExamples.map((ex, i) => (
                    <li key={i}>{t("not all of: ", "不能同时：")}{ex.forbidden.join("  ∧  ")}</li>
                  ))}
                </ul>
              </div>
            )}
            {shown.r.steps && (
              <ol className="list-decimal pl-8 font-mono text-[11.5px]" aria-label={t("Parallel plan", "并行规划")}>
                {shown.r.steps.map((st, i) => (
                  <li key={i}>{st.map((a) => a.name).join("  ‖  ") || t("(no action)", "（无动作）")}</li>
                ))}
              </ol>
            )}
            <p className="max-w-3xl text-xs text-muted">
              {t(
                "Notice where the time goes: the unsatisfiable horizons just below the answer are usually the hardest, because DPLL must refute every partial plan before it can say no, while a satisfiable formula can be finished by one lucky branch.",
                "注意时间花在哪里：紧挨答案之下的不可满足步数通常最难，因为 DPLL 必须驳倒所有部分规划才能说“不”，而可满足的公式可能靠一条幸运的分支就完成。",
              )}
            </p>
          </div>
        )}
      </div>
    </Panel>
  );
}
