"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { dpll, random3Sat, satisfies } from "@/lib/algorithms/sat";
import { PHASE_RATIOS, PHASE_SEEDS } from "@/lib/algorithms/satPhase";
import { WALK_FLIPS, WALK_N, WALK_NOISES, walksat, type WalkCell } from "@/lib/algorithms/walksat";

const SERIES = ["var(--series-1)", "var(--series-2)", "var(--series-3)", "var(--series-4)", "var(--series-5)"];
/** Flips shown in the live run's chart. */
export const TRACE_FLIPS = 2000;

const cell = (ratio: number, satisfiable: number, solved: number[], medianFlips: (number | null)[]): WalkCell => ({ ratio, m: Math.round(ratio * WALK_N), satisfiable, solved, medianFlips });
/**
 * walkTable() for n = 40, recorded because the unsatisfiable formulas each burn the whole flip budget at every noise
 * level (several seconds in a browser). The unit tests recompute it and compare.
 */
export const WALK_RECORDED: WalkCell[] = [
  cell(2, 30, [30, 30, 30, 30], [8, 8, 8, 8]),
  cell(2.5, 30, [27, 30, 30, 30], [10, 13, 14, 13]),
  cell(3, 30, [23, 30, 30, 30], [15, 16, 19.5, 22]),
  cell(3.5, 30, [14, 30, 30, 30], [24, 49.5, 37, 45]),
  cell(4, 23, [10, 23, 23, 23], [43, 230, 112, 138]),
  cell(4.5, 10, [0, 9, 10, 10], [null, 136, 331, 164]),
  cell(5, 2, [0, 2, 2, 2], [null, 207.5, 231, 269]),
  cell(5.5, 1, [0, 1, 1, 1], [null, 597, 295, 103]),
  cell(6, 0, [0, 0, 0, 0], [null, null, null, null]),
  cell(6.5, 0, [0, 0, 0, 0], [null, null, null, null]),
  cell(7, 0, [0, 0, 0, 0], [null, null, null, null]),
];

const noiseName = (p: number) => `p = ${p}`;

/** WalkSAT on the phase-transition formulas: what local search finds, and what it can never show. */
export function WalkSat() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const at4 = WALK_RECORDED.find((c) => c.ratio === 4)!;
  return (
    <div className="space-y-3 border-t border-line pt-4" data-walksat>
      <h3 className="font-medium">{t("Local search for a model: WalkSAT", "用局部搜索找模型：WalkSAT")}</h3>
      <p className="text-sm">
        {t(
          `DPLL builds an assignment one variable at a time and backtracks, so it either finds a model or proves there is none. WalkSAT instead starts from a random complete assignment and repairs it. While some clause is false it picks one false clause at random and flips one of its three variables: a variable whose flip makes no true clause false, if there is one; otherwise, with probability p (the noise), a random variable of the clause, and else the variable whose flip makes the fewest true clauses false. Here it runs on the same ${PHASE_SEEDS} seeded formulas with n = ${WALK_N} as the phase-transition charts above, with at most ${WALK_FLIPS.toLocaleString()} flips each.`,
          `DPLL 一次给一个变量赋值并回溯，所以它要么找到模型，要么证明不存在模型。WalkSAT 则从一个随机的完整赋值出发去修补它。只要还有子句为假，它就随机选一个为假的子句，翻转其中三个变量之一：如果有翻转后不会让任何为真子句变假的变量，就翻转它；否则以概率 p（噪声，noise）翻转该子句中的随机变量，不然就翻转让最少为真子句变假的变量。这里它在上面相变图所用的同一批 ${PHASE_SEEDS} 个带种子、n = ${WALK_N} 的公式上运行，每个公式最多翻转 ${WALK_FLIPS.toLocaleString()} 次。`,
        )}
      </p>
      <Predict
        question={{
          en: `At ratio 4 (n = ${WALK_N}, ${at4.m} clauses), DPLL finds ${at4.satisfiable} of the ${PHASE_SEEDS} formulas satisfiable. How many does WalkSAT solve within ${WALK_FLIPS.toLocaleString()} flips with no noise (p = 0, always the least damaging flip)?`,
          zh: `在比值 4（n = ${WALK_N}，${at4.m} 个子句）下，DPLL 判定 ${PHASE_SEEDS} 个公式中有 ${at4.satisfiable} 个可满足。不加噪声（p = 0，总是选破坏最少的翻转）时，WalkSAT 在 ${WALK_FLIPS.toLocaleString()} 次翻转内能解出多少个？`,
        }}
        options={[
          { en: `All ${at4.satisfiable}: always taking the best flip is the fastest way down`, zh: `全部 ${at4.satisfiable} 个：总选最好的翻转是下降最快的方式` },
          { en: `About ${at4.solved[0]}: without noise it often gets stuck`, zh: `约 ${at4.solved[0]} 个：没有噪声时它常常被困住` },
          { en: `More than ${at4.satisfiable}: local search can satisfy formulas DPLL gives up on`, zh: `多于 ${at4.satisfiable} 个：局部搜索能满足 DPLL 放弃的公式` },
        ]}
        answer={1}
        explanation={{
          en: `${at4.solved[0]}. With p = 0 the walk is greedy: when every flip in the chosen clause breaks some other clause, it takes the least bad one, and it can cycle among a few nearly satisfying assignments for the whole budget, a local minimum like hill climbing's in the Constraint Satisfaction Lab. A little noise lets it walk out: with p = 0.2, 0.5 or 0.8 it solves all ${at4.satisfiable}. More than ${at4.satisfiable} is impossible: DPLL is complete, so the other ${PHASE_SEEDS - at4.satisfiable} formulas have no model at all.`,
          zh: `${at4.solved[0]} 个。p = 0 时游走是贪心的：当所选子句中每个翻转都会破坏别的子句时，它选最不坏的一个，可能在几个几乎满足的赋值之间循环，耗尽全部预算，这是局部极小值，就像约束满足实验室中爬山法遇到的那样。加一点噪声就能走出去：p = 0.2、0.5 或 0.8 时它解出全部 ${at4.satisfiable} 个。多于 ${at4.satisfiable} 个是不可能的：DPLL 是完备的，所以另外 ${PHASE_SEEDS - at4.satisfiable} 个公式根本没有模型。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && (
        <>
          <WalkTable rows={WALK_RECORDED} />
          <WalkRun />
        </>
      )}
    </div>
  );
}

/** Formulas solved at each noise level against the clause ratio, beside how many DPLL finds satisfiable. */
export function WalkTable({ rows }: { rows: WalkCell[] }) {
  const { t } = useT();
  const data = rows.map((c) => Object.fromEntries([["ratio", c.ratio], ["dpll", c.satisfiable], ...WALK_NOISES.map((p, k) => [`w${k}`, c.solved[k]])]));
  const missedNoisy = rows.reduce((s, c) => s + c.satisfiable - c.solved[1], 0);
  const greedyMissed = rows.reduce((s, c) => s + c.satisfiable - c.solved[0], 0);
  const sat = rows.reduce((s, c) => s + c.satisfiable, 0);
  return (
    <div className="space-y-3" data-walk-table={rows.map((c) => `${c.ratio}:${c.satisfiable}|${c.solved.join(",")}`).join(";")}>
      <figure className="space-y-1">
        <figcaption className="font-mono text-[11px] text-muted">{t(`formulas of ${PHASE_SEEDS} solved, n = ${WALK_N}`, `${PHASE_SEEDS} 个公式中解出的个数，n = ${WALK_N}`)}</figcaption>
        <div className="h-60 border border-line bg-surface/50 p-2">
          <ResponsiveContainer>
            <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }} title={t("Formulas WalkSAT solves by clause-to-variable ratio", "按子句与变量之比 WalkSAT 解出的公式数")} desc={t(`For each ratio m / n from ${rows[0].ratio} to ${rows[rows.length - 1].ratio}, how many of ${PHASE_SEEDS} random 3-SAT formulas with ${WALK_N} variables are satisfiable (found by DPLL) and how many WalkSAT solves within ${WALK_FLIPS} flips at each noise level.` + CHART_KEYS.en, `对每个比值 m / n（从 ${rows[0].ratio} 到 ${rows[rows.length - 1].ratio}），${PHASE_SEEDS} 个有 ${WALK_N} 个变量的随机 3-SAT 公式中可满足的个数（由 DPLL 判定），以及每种噪声下 WalkSAT 在 ${WALK_FLIPS} 次翻转内解出的个数。` + CHART_KEYS.zh)}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
              <XAxis dataKey="ratio" type="number" domain={[rows[0].ratio, rows[rows.length - 1].ratio]} ticks={[...PHASE_RATIOS].filter((r) => Number.isInteger(r))} stroke="var(--muted)" fontSize={11} label={{ value: "m / n", position: "insideBottom", offset: -2, fill: "var(--muted)", fontSize: 11 }} />
              <YAxis domain={[0, PHASE_SEEDS]} ticks={[0, 10, 20, 30]} stroke="var(--muted)" fontSize={11} />
              <Tooltip {...tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              {WALK_NOISES.map((p, k) => (
                <Line key={p} type="monotone" dataKey={`w${k}`} name={`WalkSAT ${noiseName(p)}`} stroke={SERIES[k]} strokeWidth={2} />
              ))}
              <Line type="monotone" dataKey="dpll" name={t("satisfiable (DPLL)", "可满足（DPLL）")} stroke="var(--text)" strokeDasharray="4 4" strokeWidth={1.5} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </figure>
      <div className="overflow-x-auto">
        <table className="min-w-max font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-3 font-normal">m / n</th>
              <th className="pr-3 font-normal">m</th>
              <th className="pr-3 font-normal">{t("satisfiable (DPLL)", "可满足（DPLL）")}</th>
              {WALK_NOISES.map((p) => (
                <th key={p} className="pr-3 font-normal">
                  {noiseName(p)}
                </th>
              ))}
              <th className="pr-3 font-normal">{t("median flips, p = 0.5", "翻转次数中位数，p = 0.5")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.ratio} className="border-t border-line">
                <td className="pr-3">{c.ratio}</td>
                <td className="pr-3">{c.m}</td>
                <td className="pr-3">{c.satisfiable}</td>
                {c.solved.map((s, k) => (
                  <td key={k} className={`pr-3 ${s < c.satisfiable ? "text-[var(--warning)]" : ""}`}>
                    {s}
                  </td>
                ))}
                <td className="pr-3">{c.medianFlips[2] ?? "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm" data-walk-note>
        {t(
          `Of the ${sat} satisfiable formulas, greedy WalkSAT (p = 0) misses ${greedyMissed}; with p = 0.2 it misses ${missedNoisy}, and with 0.5 or 0.8 none (amber marks a count below DPLL's). From ratio 6 up no formula is satisfiable, so every WalkSAT run there spends all ${WALK_FLIPS.toLocaleString()} flips and stops with the same answer it gives on a hard satisfiable formula: "not found". Only a complete method such as DPLL can tell the two apart. Median flips are over the formulas solved, and grow near the transition.`,
          `在 ${sat} 个可满足的公式中，贪心的 WalkSAT（p = 0）漏掉 ${greedyMissed} 个；p = 0.2 时漏掉 ${missedNoisy} 个，0.5 或 0.8 时一个不漏（琥珀色表示少于 DPLL 的个数）。从比值 6 起没有公式可满足，所以那里每次 WalkSAT 运行都用完全部 ${WALK_FLIPS.toLocaleString()} 次翻转，停下时给出的答案和在难的可满足公式上一样：“没找到”。只有像 DPLL 这样的完备方法才能区分两者。翻转次数中位数只统计解出的公式，在相变附近增大。`,
        )}
      </p>
    </div>
  );
}

/** One live WalkSAT run on a chosen formula: false clauses after each flip, and what DPLL says about the formula. */
export function WalkRun() {
  const { t } = useT();
  const [ratio, setRatio] = useState(4.5);
  const [seed, setSeed] = useState(1);
  const [noise, setNoise] = useState<number>(0.5);
  const run = useMemo(() => {
    const m = Math.round(ratio * WALK_N);
    const f = random3Sat(WALK_N, m, seed);
    const r = walksat(WALK_N, f, { seed: 999 + seed, noise, maxFlips: WALK_FLIPS, traceLimit: TRACE_FLIPS + 1 });
    const falseLeft = f.filter((c) => !satisfies(r.model, [c])).length;
    return { m, r, falseLeft, dpllSat: dpll(WALK_N, f).sat };
  }, [ratio, seed, noise]);
  const data = run.r.trace.map((k, i) => ({ flip: i, k }));
  const { r } = run;
  return (
    <div className="space-y-2" data-walk-run={`${ratio}|${seed}|${noise}|${r.sat ? r.flips : "no"}|${run.dpllSat ? "sat" : "unsat"}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-0.5 font-mono text-xs text-muted">
          m / n
          <select className={selectClass} value={ratio} onChange={(e) => setRatio(Number(e.target.value))}>
            {PHASE_RATIOS.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-0.5 font-mono text-xs text-muted">
          {t("formula (seed)", "公式（种子）")}
          <select className={selectClass} value={seed} onChange={(e) => setSeed(Number(e.target.value))}>
            {Array.from({ length: PHASE_SEEDS }, (_, i) => i + 1).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-0.5 font-mono text-xs text-muted">
          {t("noise", "噪声")}
          <select className={selectClass} value={noise} onChange={(e) => setNoise(Number(e.target.value))}>
            {WALK_NOISES.map((p) => (
              <option key={p} value={p}>
                {noiseName(p)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <figure className="space-y-1">
        <figcaption className="font-mono text-[11px] text-muted">{t(`false clauses after each flip (first ${TRACE_FLIPS.toLocaleString()} flips)`, `每次翻转后为假的子句数（前 ${TRACE_FLIPS.toLocaleString()} 次翻转）`)}</figcaption>
        <div className="h-48 border border-line bg-surface/50 p-2">
          <ResponsiveContainer>
            <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }} title={t("False clauses during one WalkSAT run", "一次 WalkSAT 运行中为假的子句数")} desc={t(`The number of false clauses at the start and after each of the first ${TRACE_FLIPS} flips of WalkSAT on the chosen formula.` + CHART_KEYS.en, `WalkSAT 在所选公式上开始时以及前 ${TRACE_FLIPS} 次翻转每次之后为假的子句数。` + CHART_KEYS.zh)}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
              <XAxis dataKey="flip" type="number" domain={[0, "dataMax"]} stroke="var(--muted)" fontSize={11} label={{ value: t("flip", "翻转"), position: "insideBottom", offset: -2, fill: "var(--muted)", fontSize: 11 }} />
              <YAxis allowDecimals={false} stroke="var(--muted)" fontSize={11} />
              <Tooltip {...tooltipStyle} />
              <Line type="stepAfter" dataKey="k" name={t("false clauses", "为假的子句")} stroke="var(--series-3)" strokeWidth={1.5} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </figure>
      <p className="text-sm">
        {r.sat
          ? t(`WalkSAT found a model of these ${run.m} clauses after ${r.flips.toLocaleString()} flips, and the model checks: every clause is true.`, `WalkSAT 在 ${r.flips.toLocaleString()} 次翻转后找到了这 ${run.m} 个子句的模型，经检验每个子句都为真。`)
          : t(
              `WalkSAT gave up after ${WALK_FLIPS.toLocaleString()} flips with ${run.falseLeft} of ${run.m} clauses false. DPLL says this formula is ${run.dpllSat ? "satisfiable, so WalkSAT missed a model that exists" : "unsatisfiable, so no model exists; WalkSAT's failure alone could not have told you that"}.`,
              `WalkSAT 在 ${WALK_FLIPS.toLocaleString()} 次翻转后放弃，${run.m} 个子句中仍有 ${run.falseLeft} 个为假。DPLL 判定这个公式${run.dpllSat ? "可满足，所以 WalkSAT 错过了一个确实存在的模型" : "不可满足，所以模型不存在；仅凭 WalkSAT 的失败无法得出这个结论"}。`,
            )}
      </p>
    </div>
  );
}
