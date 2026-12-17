"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { useLab } from "@/hooks/useLab";
import { usePlayer } from "@/hooks/usePlayer";
import { explainIn } from "@/lib/i18n/explain";
import { parse, satisfiable, showClause, toCNF, type Expr } from "@/lib/algorithms/logic";
import { dpll, dpllFrames, type DpllStep } from "@/lib/algorithms/sat";
import { SimControls, buttonClass, selectClass } from "@/components/simulation/Controls";
import { Metric, Panel } from "@/components/simulation/StatePanel";
import { Pseudocode } from "@/components/simulation/Pseudocode";

const PRESETS = [
  "(P | Q) & (!P | R) & (!Q | R) & !R",
  "(A | B) & (!A | C) & (!B | !C) & (A | !C)",
  "(P -> Q) & (Q -> R) & P & !R",
  "(X <-> Y) & (Y <-> !Z) & (X | Z)",
  "(A | B | C) & (!A | !B) & (!B | !C) & (!A | !C) & (!A | B)",
];

const LINES = [
  "DPLL(F, assignment):",
  "  repeat: if a clause has all literals false → conflict, return failure",
  "          if a clause has one open literal and the rest false → set it true (unit propagation)",
  "  if every clause has a true literal → return assignment (a model)",
  "  choose an open variable v (most frequent in the shortest open clauses)",
  "  try v = true: if DPLL(F, assignment ∪ {v}) succeeds → return it",
  "  undo; try v = false: if DPLL(F, assignment ∪ {¬v}) succeeds → return it",
  "  undo; return failure (backtrack)",
];
const LINE: Record<DpllStep["kind"], number> = { conflict: 1, propagate: 2, sat: 3, decide: 5, backtrack: 7 };

function tryParse(s: string): { e: Expr | null; err: string | null } {
  try {
    return { e: parse(s), err: null };
  } catch (x) {
    return { e: null, err: (x as Error).message };
  }
}

/** DPLL on the CNF of an expression, replayed step by step. */
export function DpllLab() {
  const { t, lang } = useT();
  const lab = useLab("logic");
  const [src, setSrc] = useState(PRESETS[0]);
  const [prediction, setPrediction] = useState("");
  const [revealed, setRevealed] = useState(false);
  const { e, err } = useMemo(() => tryParse(src), [src]);
  const cnf = useMemo(() => (e ? toCNF(e) : null), [e]);
  const run = useMemo(() => {
    if (!cnf || cnf.tooLarge) return null;
    const r = dpll(cnf.vars.length, cnf.clauses, { traceLimit: 400 });
    return { r, frames: dpllFrames(cnf.clauses, r.trace) };
  }, [cnf]);
  const player = usePlayer(run ? run.frames.length : 1, { resetKey: src });
  const frame = run?.frames[player.index];
  const vars = cnf?.vars ?? [];
  const name = (l: number) => (l > 0 ? vars[l - 1] : `¬${vars[-l - 1]}`);
  const agree = e && run ? (satisfiable(e) !== null) === run.r.sat : true;
  const describe = (s: DpllStep | null | undefined) => {
    if (!s) return t("Start: nothing assigned. First, unit propagation over every clause.", "开始：尚未赋值。首先对所有子句做单元传播。");
    const c = s.clause !== undefined ? `C${s.clause + 1}` : "";
    switch (s.kind) {
      case "decide":
        return t(`Decide ${name(s.literal!)} (decision level ${s.depth + 1}). This is a guess that may be undone.`, `决策 ${name(s.literal!)}（决策层 ${s.depth + 1}）。这是一次猜测，之后可能撤销。`);
      case "propagate":
        return t(`Unit propagation: every other literal of ${c} is false, so ${name(s.literal!)} is forced. No guessing.`, `单元传播：${c} 的其他文字都为假，所以 ${name(s.literal!)} 被迫成立。无需猜测。`);
      case "conflict":
        return t(`Conflict: every literal of ${c} is false under this assignment.`, `冲突：在这个赋值下 ${c} 的所有文字都为假。`);
      case "backtrack":
        return t(`Backtrack: undo ${name(s.literal!)} and everything propagated from it.`, `回溯：撤销 ${name(s.literal!)} 以及由它传播出的一切。`);
      case "sat":
        return t("Every clause has a true literal: the assignment is a model.", "每个子句都有一个真文字：该赋值是一个模型。");
    }
  };
  const tone: Record<string, string> = { satisfied: "text-solution", unit: "text-warn", conflict: "text-err", open: "text-fg" };
  const statusText: Record<string, string> = { satisfied: t("satisfied", "已满足"), unit: t("unit", "单元"), conflict: t("conflict", "冲突"), open: t("open", "未定") };
  return (
    <div className="space-y-3" data-dpll>
      <p className="max-w-3xl text-xs text-muted">
        {t(
          "A truth table checks all 2ⁿ rows. DPLL searches instead: it converts the formula to clauses (CNF), forces whatever the clauses force (unit propagation), guesses only when nothing is forced, and backtracks on a conflict. It is the same procedure the planning lab uses to solve planning as satisfiability, here small enough to watch.",
          "真值表检查全部 2ⁿ 行。DPLL 改为搜索：它把公式转成子句（CNF），先推出子句强制的一切（单元传播），只有在没有被强制的文字时才猜测，遇到冲突就回溯。规划实验室用同一个过程求解“规划即可满足性”，这里规模小到可以逐步观察。",
        )}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <input value={src} onChange={(ev) => setSrc(ev.target.value)} className="min-w-[18rem] flex-1 rounded border border-line bg-bg px-3 py-1.5 font-mono text-sm" aria-label={t("Formula for DPLL", "DPLL 的公式")} />
        <select className={selectClass} value="" onChange={(ev) => ev.target.value && (setSrc(ev.target.value), setRevealed(false))} aria-label={t("DPLL example", "DPLL 示例")}>
          <option value="">{t("Examples…", "示例…")}</option>
          {PRESETS.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      </div>
      {err && <div className="font-mono text-xs text-err">{explainIn(lang, err)}</div>}
      {cnf?.tooLarge && <div className="text-xs text-warn">{t("The CNF would exceed 256 clauses (distributing ∨ over ∧ grows exponentially). Try a shorter formula.", "CNF 会超过 256 个子句（∨ 对 ∧ 的分配会指数增长）。请换一个更短的公式。")}</div>}
      {cnf && run && frame && (
        <>
          <div className="border border-line bg-surface/70 p-3 text-[13px]">
            <div className="font-mono text-[10px] uppercase tracking-widest text-accent-2">{t("Predict before running", "运行前预测")}</div>
            <label className="mt-1 flex flex-wrap items-center gap-2">
              <span>{t("Will DPLL find a model of this formula?", "DPLL 会找到这个公式的模型吗？")}</span>
              <select className={selectClass} value={prediction} onChange={(ev) => setPrediction(ev.target.value)} aria-label={t("DPLL prediction", "DPLL 预测")}>
                <option value="">{t("— choose —", "— 选择 —")}</option>
                <option value="sat">{t("yes, satisfiable", "会，可满足")}</option>
                <option value="unsat">{t("no, unsatisfiable", "不会，不可满足")}</option>
              </select>
              <button className={buttonClass} disabled={!prediction} onClick={() => setRevealed(true)}>
                {t("Reveal", "揭晓")}
              </button>
            </label>
            {revealed && prediction && (
              <p className={`mt-1 ${(prediction === "sat") === run.r.sat ? "text-solution" : "text-warn"}`} data-dpll-verdict>
                {run.r.sat
                  ? t(`Satisfiable: DPLL found a model after ${run.r.decisions} decision(s) and ${run.r.propagations} propagation(s).`, `可满足：DPLL 在 ${run.r.decisions} 次决策、${run.r.propagations} 次传播后找到模型。`)
                  : t(`Unsatisfiable: every branch ends in a conflict (${run.r.decisions} decision(s), ${run.r.conflicts} conflict(s)). That exhaustive failure is the proof.`, `不可满足：每条分支都以冲突结束（${run.r.decisions} 次决策，${run.r.conflicts} 次冲突）。这种穷尽的失败就是证明。`)}{" "}
                {(prediction === "sat") === run.r.sat ? t("Your prediction was right.", "你的预测正确。") : t("Your prediction was wrong; replay the steps to see why.", "你的预测错了；回放各步看看原因。")}
              </p>
            )}
          </div>
          <SimControls
            player={player}
            onSave={() =>
              lab.save(
                `Logic · DPLL · ${src}`,
                { experiment: "dpll", formula: src },
                `${run.r.sat ? "Satisfiable" : "Unsatisfiable"}; ${cnf.clauses.length} clauses; ${run.r.decisions} decisions, ${run.r.propagations} propagations, ${run.r.conflicts} conflicts.`,
                run.frames.slice(1).map((f, i) => ({ step: i + 1, kind: f.step!.kind, literal: f.step!.literal ? name(f.step!.literal) : "", clause: f.step!.clause !== undefined ? `C${f.step!.clause + 1}` : "" })),
              )
            }
          />
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <Panel title={t(`CNF: ${cnf.clauses.length} clauses over ${vars.length} variables`, `CNF：${vars.length} 个变量上的 ${cnf.clauses.length} 个子句`)}>
              <ol className="space-y-0.5 font-mono text-[12px]" aria-label={t("Clauses", "子句")}>
                {cnf.clauses.map((c, i) => (
                  <li key={i} className={`flex justify-between gap-3 ${frame.step?.clause === i ? "bg-accent/10" : ""}`} data-dpll-clause={i + 1} data-status={frame.status[i]}>
                    <span>
                      <span className="text-muted">C{i + 1}</span> {showClause(c, vars)}
                    </span>
                    <span className={tone[frame.status[i]]}>{statusText[frame.status[i]]}</span>
                  </li>
                ))}
              </ol>
            </Panel>
            <div className="space-y-3">
              <Pseudocode lines={LINES} active={frame.step ? LINE[frame.step.kind] : 2} title="DPLL" />
              <p className="text-[13px]" aria-live="polite" data-dpll-step>
                {describe(frame.step)}
              </p>
              <div className="font-mono text-[12px]" data-dpll-trail>
                <span className="text-muted">{t("assignment trail: ", "赋值轨迹：")}</span>
                {frame.trail.length === 0 && <span className="text-muted">∅</span>}
                {frame.trail.map((l, i) => (
                  <span key={i} className={frame.decisions.includes(i) ? "text-warn" : "text-accent"}>
                    {frame.decisions.includes(i) ? " | " : " "}
                    {name(l)}
                  </span>
                ))}
              </div>
              <p className="text-[11px] text-muted">{t("Amber literals after | are decisions (guesses); green ones were forced by propagation.", "| 之后的琥珀色文字是决策（猜测）；绿色文字由传播强制得出。")}</p>
              <div className="flex flex-wrap gap-2">
                <Metric label={t("decisions", "决策")} value={run.r.decisions} />
                <Metric label={t("propagations", "传播")} value={run.r.propagations} />
                <Metric label={t("conflicts", "冲突")} value={run.r.conflicts} />
                <Metric label={t("truth-table rows", "真值表行数")} value={2 ** vars.length} />
                <Metric label={t("agrees with truth table", "与真值表一致")} value={agree ? t("yes", "是") : t("no", "否")} tone={agree ? "accent" : "err"} />
              </div>
              {run.r.trace.length >= 400 && <p className="text-[11px] text-warn">{t("Only the first 400 steps are replayed.", "只回放前 400 步。")}</p>}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
