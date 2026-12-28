"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { LAMBDA_CURVE_EPISODES, LAMBDA_SEEDS, LAMBDA_TARGET, lambdaSweep, type LambdaRow, type TraceKind } from "@/lib/algorithms/rl";

const fmt1 = (x: number) => (Math.round(x * 10) / 10).toFixed(1);
const SERIES = ["var(--series-1)", "var(--series-2)", "var(--series-3)", "var(--series-4)", "var(--series-5)"];
/** Accumulating traces with α = 0.5 and λ = 0.95, over seeds 1–10: mean falls per run of 500 episodes, and seeds that ever reach a moving average of −30 (rerun in the unit tests). */
export const LAMBDA_COLLAPSE_RECORDED = { falls: 456.7, reached: 2 };
const ALPHAS = [0.5, 0.2] as const;

/** SARSA(λ) on the cliff: eligibility traces against one-step SARSA, behind a prediction. */
export function TraceBlock() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const [kind, setKind] = useState<TraceKind>("replacing");
  const [alpha, setAlpha] = useState<number>(0.5);
  return (
    <div className="space-y-2 border-t border-line pt-3" data-cliff-lambda>
      <h3 className="font-medium">{t("Spreading credit back at once: SARSA(λ)", "一次把功劳传回去：SARSA(λ)")}</h3>
      <p className="text-sm">
        {t(
          "n-step SARSA has to wait n steps before it can update. Eligibility traces get a similar effect online: every state-action pair keeps a trace e that is bumped when the pair is visited and then shrinks by γλ each step. Each TD error δ = R + γQ(S′, A′) − Q(S, A) then updates every pair at once, Q ← Q + αδe, so a fall's penalty reaches the moves that led to it in a single step. λ = 0 is one-step SARSA; λ near 1 gives credit far back. An accumulating trace adds 1 at each visit, so a pair visited again and again while the agent wanders can build a trace well above 1 (up to 1 / (1 − γλ)); a replacing trace resets it to 1. Same cliff, ε = 0.1, 500 episodes, seeds 1 to 10.",
          "n 步 SARSA 必须等 n 步才能更新。资格迹（eligibility trace）可以在线地达到类似效果：每个状态-动作对都有一个迹 e，被访问时增加，此后每步按 γλ 缩小。每个 TD 误差 δ = R + γQ(S′, A′) − Q(S, A) 都同时更新所有的对，Q ← Q + αδe，所以掉落的惩罚一步之内就能传到导致它的那些动作上。λ = 0 就是一步 SARSA；λ 接近 1 时功劳能传得很远。累积迹（accumulating trace）每次访问加 1，所以智能体来回游荡时反复访问的对，其迹可以远大于 1（最多 1 / (1 − γλ)）；替换迹（replacing trace）则把它重置为 1。同一个悬崖，ε = 0.1，500 个回合，种子 1 到 10。",
        )}
      </p>
      <Predict
        question={{
          en: "Accumulating traces, α = 0.5, λ = 0.95 (so γλ = 0.95 with γ = 1). What happens over 500 episodes?",
          zh: "累积迹，α = 0.5，λ = 0.95（γ = 1，所以 γλ = 0.95）。500 个回合中会发生什么？",
        }}
        options={[
          { en: "It learns fastest: credit reaches furthest back", zh: "学得最快：功劳传得最远" },
          { en: "It learns about as well as λ = 0.9", zh: "学得和 λ = 0.9 差不多" },
          { en: "It keeps falling off the cliff and rarely learns a route", zh: "它不停地掉下悬崖，很少学会一条路线" },
        ]}
        answer={2}
        explanation={{
          en: `It collapses: a mean of ${fmt1(LAMBDA_COLLAPSE_RECORDED.falls)} falls in 500 episodes, and only ${LAMBDA_COLLAPSE_RECORDED.reached} of 10 seeds ever reach a moving average of −30. While the agent wanders, the same pairs are visited again and again and their traces grow towards 1 / (1 − 0.95) = 20, so αe can be far above 1 and one TD error overshoots the values badly. Replacing traces cap e at 1, and the same α and λ then learn normally; a smaller α also helps.`,
          zh: `它崩溃了：500 个回合中平均掉落 ${fmt1(LAMBDA_COLLAPSE_RECORDED.falls)} 次，10 个种子中只有 ${LAMBDA_COLLAPSE_RECORDED.reached} 个曾经让移动平均达到 −30。智能体游荡时，同样的对被反复访问，它们的迹会增长到接近 1 / (1 − 0.95) = 20，于是 αe 可以远大于 1，一个 TD 误差就让值严重超调。替换迹把 e 限制在 1，同样的 α 和 λ 就能正常学习；更小的 α 也有帮助。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-0.5 font-mono text-xs text-muted">
              {t("Traces", "迹的类型")}
              <select className={selectClass} value={kind} onChange={(e) => setKind(e.target.value as TraceKind)}>
                <option value="replacing">{t("replacing (reset to 1)", "替换（重置为 1）")}</option>
                <option value="accumulating">{t("accumulating (add 1)", "累积（加 1）")}</option>
              </select>
            </label>
            <label className="flex flex-col gap-0.5 font-mono text-xs text-muted">
              {t("Step size α", "步长 α")}
              <select className={selectClass} value={alpha} onChange={(e) => setAlpha(Number(e.target.value))}>
                {ALPHAS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <LambdaResults kind={kind} alpha={alpha} />
        </>
      )}
    </div>
  );
}

function LambdaResults({ kind, alpha }: { kind: TraceKind; alpha: number }) {
  const rows = useMemo(() => lambdaSweep(kind, alpha), [kind, alpha]);
  return <LambdaView rows={rows} kind={kind} alpha={alpha} />;
}

/** The table and chart for one trace kind and step size. */
export function LambdaView({ rows, kind, alpha }: { rows: LambdaRow[]; kind: TraceKind; alpha: number }) {
  const { t } = useT();
  const data = Array.from({ length: rows[0].curve.length }, (_, e) => Object.fromEntries([["episode", e + 1], ...rows.map((r) => [`l${r.lambda}`, Math.round(r.curve[e] * 10) / 10])]));
  const fastest = rows.reduce((a, b) => (b.median < a.median ? b : a));
  const kindName = kind === "replacing" ? t("replacing", "替换") : t("accumulating", "累积");
  return (
    <div className="space-y-2">
      <p id="lambda-table-cap" className="text-sm">
        {t(
          `${kindName[0].toUpperCase() + kindName.slice(1)} traces, α = ${alpha}, means over ${LAMBDA_SEEDS} seeds. "Learned" is the episode at which the 20-episode moving average first reaches −${-LAMBDA_TARGET} per episode (the safe route scores −17), as a median over the seeds.`,
          `${kindName}迹，α = ${alpha}，${LAMBDA_SEEDS} 个种子的平均。“学会”指 20 回合移动平均首次达到每回合 −${-LAMBDA_TARGET} 时的回合数（安全路线得 −17），取各种子的中位数。`,
        )}
      </p>
      <div className="overflow-x-auto">
        <table
          className="w-full max-w-xl border border-line font-mono text-[11.5px]"
          aria-describedby="lambda-table-cap"
          data-cliff-lambda-table={rows.map((r) => `${r.lambda}:${Number.isFinite(r.median) ? r.median : "never"}|${r.reached}|${fmt1(r.first50)}|${fmt1(r.last100)}|${fmt1(r.falls)}`).join(";")}
        >
          <thead className="bg-surface text-muted">
            <tr>
              <th className="px-2 py-1 text-left font-normal">λ</th>
              <th className="px-2 py-1 text-right font-normal">{t("learned (median episode)", "学会（中位回合）")}</th>
              <th className="px-2 py-1 text-right font-normal">{t("seeds that learn", "学会的种子数")}</th>
              <th className="px-2 py-1 text-right font-normal">{t("first 50", "前 50 回合")}</th>
              <th className="px-2 py-1 text-right font-normal">{t("last 100", "后 100 回合")}</th>
              <th className="px-2 py-1 text-right font-normal">{t("falls", "掉落")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.lambda} className="border-t border-line">
                <td className="px-2 py-1">{r.lambda}</td>
                <td className={`px-2 py-1 text-right ${r === fastest ? "text-solution" : ""}`}>{Number.isFinite(r.median) ? r.median : t("never", "从未")}</td>
                <td className="px-2 py-1 text-right">{r.reached} / {LAMBDA_SEEDS}</td>
                <td className="px-2 py-1 text-right">{fmt1(r.first50)}</td>
                <td className="px-2 py-1 text-right">{fmt1(r.last100)}</td>
                <td className={`px-2 py-1 text-right ${r.falls > 100 ? "text-[var(--error)]" : ""}`}>{fmt1(r.falls)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="h-56 border border-line bg-surface/50 p-2">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }} title={t("Reward per episode while learning, by λ", "学习过程中每回合的奖励（按 λ）")} desc={t(`20-episode moving average of the reward per episode for the first ${LAMBDA_CURVE_EPISODES} episodes, averaged over ${LAMBDA_SEEDS} seeds, one line per λ.` + CHART_KEYS.en, `前 ${LAMBDA_CURVE_EPISODES} 个回合每回合奖励的 20 回合移动平均，${LAMBDA_SEEDS} 个种子取平均，每个 λ 一条线。` + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
            <XAxis dataKey="episode" type="number" domain={[1, LAMBDA_CURVE_EPISODES]} ticks={[1, 25, 50, 75, 100, 125, 150]} stroke="var(--muted)" fontSize={11} label={{ value: t("episode", "回合"), position: "insideBottom", offset: -2, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis stroke="var(--muted)" fontSize={11} domain={[-120, 0]} allowDataOverflow />
            <Tooltip {...tooltipStyle} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            {rows.map((r, i) => (
              <Line key={r.lambda} type="monotone" dataKey={`l${r.lambda}`} name={`λ = ${r.lambda}`} stroke={SERIES[i]} strokeWidth={2} dot={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="text-sm" data-cliff-lambda-note>
        {t(
          `Fastest here: λ = ${fastest.lambda} (median episode ${fastest.median}, against ${rows[0].median} for one-step SARSA). Some λ between 0 and 1 helps, because a penalty or the goal's pull reaches many earlier moves at once; too large a λ hands credit to moves that had little to do with the outcome, and with accumulating traces and a large α it can wreck learning altogether.`,
          `这里最快的是 λ = ${fastest.lambda}（中位回合 ${fastest.median}，一步 SARSA 为 ${rows[0].median}）。0 与 1 之间的某个 λ 有帮助，因为惩罚或目标的吸引一次就能传到许多更早的动作上；λ 太大则会把功劳分给与结果关系不大的动作，在累积迹和较大的 α 下甚至会彻底破坏学习。`,
        )}
      </p>
    </div>
  );
}
