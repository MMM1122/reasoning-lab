"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { hardestRatio, PHASE_RATIOS, PHASE_SEEDS, phaseTransition, type PhaseCell } from "@/lib/algorithms/satPhase";

const SERIES = ["var(--series-1)", "var(--series-2)", "var(--series-3)"];
/** The ratios offered in the prediction, in option order. */
export const PREDICT_RATIOS = [2, 4.5, 7] as const;

/** Random 3-SAT across clause-to-variable ratios: how many problems are satisfiable, and how hard DPLL finds them. */
export function PhaseTransition() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const rows = useMemo(() => (revealed ? phaseTransition() : null), [revealed]);
  return (
    <div className="space-y-3 border-t border-line pt-4" data-sat-phase>
      <h3 className="font-medium">{t("Where the hard problems are: the satisfiability phase transition", "难题在哪里：可满足性的相变（phase transition）")}</h3>
      <p className="text-sm">
        {t(
          `A random 3-SAT problem has n variables and m clauses, each clause three distinct variables with random signs. With few clauses per variable almost every problem is satisfiable; with many, almost none is. The share drops steeply around m / n ≈ 4.3, and it drops more steeply the larger n is. Here DPLL (unit propagation and backtracking, the solver in the panel above) runs on ${PHASE_SEEDS} seeded problems at each ratio for n = 20, 40 and 60, and the work it needs is counted in decisions (branching choices).`,
          `随机 3-SAT 问题有 n 个变量和 m 个子句，每个子句由三个不同的变量组成，符号随机。每个变量对应的子句很少时，几乎每个问题都可满足；很多时几乎没有一个可满足。可满足的比例在 m / n ≈ 4.3 附近急剧下降，n 越大下降越陡。这里在每个比值下、对 n = 20、40 和 60 各运行 ${PHASE_SEEDS} 个带种子的问题，用 DPLL（单元传播加回溯，即上面面板中的求解器）求解，并以决策次数（分支选择）计量它所需的工作。`,
        )}
      </p>
      <Predict
        question={{
          en: "With 60 variables, at which clause-to-variable ratio does DPLL need the most decisions (median over 30 random problems)?",
          zh: "有 60 个变量时，在哪个子句与变量之比下 DPLL 需要的决策最多（30 个随机问题的中位数）？",
        }}
        options={[
          { en: "2: few clauses leave the most assignments to search", zh: "2：子句少，要搜索的赋值最多" },
          { en: "4.5: near where about half the problems are satisfiable", zh: "4.5：接近大约一半问题可满足的地方" },
          { en: "7: the most clauses to satisfy", zh: "7：要满足的子句最多" },
        ]}
        answer={1}
        explanation={{
          en: "4.5. With few clauses, almost any choice extends to a model, so DPLL walks to one with little backtracking. With many clauses, unit propagation finds contradictions after a few choices, so unsatisfiability is proved quickly. Near the crossover, problems are barely satisfiable or barely unsatisfiable: partial assignments look fine for a long time before failing, and DPLL must explore many of them. The peak also grows fastest with n.",
          zh: "4.5。子句少时，几乎任何选择都能扩展成一个模型，DPLL 几乎不用回溯就能走到。子句多时，单元传播在几次选择后就发现矛盾，因此很快证明不可满足。在分界附近，问题恰好可满足或恰好不可满足：部分赋值在很长时间里看起来没问题，然后才失败，DPLL 必须探索其中的许多。峰值随 n 的增长也最快。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {rows && <PhaseView rows={rows} />}
    </div>
  );
}

/** Two charts against the ratio: the share satisfiable and DPLL's median decisions, one line per problem size. */
export function PhaseView({ rows }: { rows: PhaseCell[][] }) {
  const { t } = useT();
  const ratios = rows[0].map((c) => c.ratio);
  const seeds = PHASE_SEEDS;
  const data = ratios.map((r, i) => Object.fromEntries([["ratio", r], ...rows.flatMap((row) => [[`s${row[0].n}`, row[i].sat / seeds], [`d${row[0].n}`, row[i].medianDecisions]])]));
  const big = rows[rows.length - 1];
  const small = rows[0];
  const growth = (row: PhaseCell[]) => Math.max(...row.map((c) => c.medianDecisions));
  return (
    <div className="space-y-3" data-sat-phase-table={rows.map((row) => `${row[0].n}:` + row.map((c) => `${c.sat}/${c.medianDecisions}`).join(",")).join(";")}>
      <div className="grid gap-3 md:grid-cols-2">
        <figure className="space-y-1">
          <figcaption className="font-mono text-[11px] text-muted">{t("share of problems that are satisfiable", "可满足问题的比例")}</figcaption>
        <div className="h-56 border border-line bg-surface/50 p-2">
          <ResponsiveContainer>
            <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }} title={t("Share of satisfiable problems by clause-to-variable ratio", "按子句与变量之比的可满足问题比例")} desc={t(`For each ratio m / n from ${ratios[0]} to ${ratios[ratios.length - 1]}, the share of ${seeds} random 3-SAT problems that are satisfiable, one line per number of variables.` + CHART_KEYS.en, `对每个比值 m / n（从 ${ratios[0]} 到 ${ratios[ratios.length - 1]}），${seeds} 个随机 3-SAT 问题中可满足的比例，每种变量数一条线。` + CHART_KEYS.zh)}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
              <XAxis dataKey="ratio" type="number" domain={[ratios[0], ratios[ratios.length - 1]]} ticks={[...PHASE_RATIOS].filter((r) => Number.isInteger(r))} stroke="var(--muted)" fontSize={11} label={{ value: "m / n", position: "insideBottom", offset: -2, fill: "var(--muted)", fontSize: 11 }} />
              <YAxis domain={[0, 1]} stroke="var(--muted)" fontSize={11} />
              <Tooltip {...tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              {rows.map((row, i) => (
                <Line key={row[0].n} type="monotone" dataKey={`s${row[0].n}`} name={`n = ${row[0].n}`} stroke={SERIES[i]} strokeWidth={2} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
        </figure>
        <figure className="space-y-1">
          <figcaption className="font-mono text-[11px] text-muted">{t("DPLL decisions (median)", "DPLL 决策次数（中位数）")}</figcaption>
        <div className="h-56 border border-line bg-surface/50 p-2">
          <ResponsiveContainer>
            <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }} title={t("DPLL decisions by clause-to-variable ratio", "按子句与变量之比的 DPLL 决策次数")} desc={t(`For each ratio m / n, the median number of DPLL decisions over ${seeds} random 3-SAT problems, one line per number of variables.` + CHART_KEYS.en, `对每个比值 m / n，${seeds} 个随机 3-SAT 问题上 DPLL 决策次数的中位数，每种变量数一条线。` + CHART_KEYS.zh)}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
              <XAxis dataKey="ratio" type="number" domain={[ratios[0], ratios[ratios.length - 1]]} ticks={[...PHASE_RATIOS].filter((r) => Number.isInteger(r))} stroke="var(--muted)" fontSize={11} label={{ value: "m / n", position: "insideBottom", offset: -2, fill: "var(--muted)", fontSize: 11 }} />
              <YAxis stroke="var(--muted)" fontSize={11} />
              <Tooltip {...tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              {rows.map((row, i) => (
                <Line key={row[0].n} type="monotone" dataKey={`d${row[0].n}`} name={`n = ${row[0].n}`} stroke={SERIES[i]} strokeWidth={2} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
        </figure>
      </div>
      <p className="text-sm" data-sat-phase-note>
        {t(
          `The hardest ratio is ${rows.map((row) => `${hardestRatio(row)} for n = ${row[0].n}`).join(", ")}. From n = ${small[0].n} to n = ${big[0].n} the peak grows from ${growth(small)} to ${growth(big)} median decisions, while the easy end at ratio ${ratios[0]} only goes from ${small[0].medianDecisions} to ${big[0].medianDecisions}. DPLL's worst case is exponential in n everywhere; what changes with the ratio is how often a random problem comes close to it. These are ${seeds} problems per point, so the curves are estimates and the exact peak can move by a step.`,
          `最难的比值：${rows.map((row) => `n = ${row[0].n} 时为 ${hardestRatio(row)}`).join("，")}。从 n = ${small[0].n} 到 n = ${big[0].n}，峰值从 ${growth(small)} 增长到 ${growth(big)} 次决策（中位数），而比值 ${ratios[0]} 的容易端只从 ${small[0].medianDecisions} 增加到 ${big[0].medianDecisions}。DPLL 的最坏情况在任何比值下都是 n 的指数；随比值改变的是随机问题接近最坏情况的频率。每个点只有 ${seeds} 个问题，所以曲线是估计，确切的峰值可能偏移一个步长。`,
        )}
      </p>
    </div>
  );
}

