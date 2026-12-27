"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { MAX_BIAS, MAX_BIAS_ACTIONS, maxBiasExperiment, type MaxBiasResult } from "@/lib/algorithms/rl";
import { selectClass } from "@/components/simulation/Controls";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Q-learning against Double Q-learning on the maximisation-bias example, 1,000 seeded runs each. */
export function MaxBiasLab() {
  const { t } = useT();
  const res = useMemo(() => maxBiasExperiment(MAX_BIAS), []);
  const [revealed, setRevealed] = useState(false);
  const [bActions, setBActions] = useState(MAX_BIAS.bActions);
  const shown = useMemo(() => (bActions === MAX_BIAS.bActions ? res : maxBiasExperiment({ ...MAX_BIAS, bActions })), [bActions, res]);
  const peakQ = Math.max(...res.leftQ);
  return (
    <div className="space-y-3" data-maxbias={`${pct(peakQ)}|${pct(Math.max(...res.leftDouble))}`}>
      <p className="text-sm">
        {t(
          "From state A the agent can go right, which ends the episode with reward 0, or left to state B with reward 0. B has 10 actions, and each ends the episode with a reward drawn from a normal distribution with mean −0.1 and standard deviation 1. Going left is therefore worth −0.1 on average, so the best policy always goes right. Both learners use α = 0.1 and ε = 0.1 for 300 episodes; each is run 1,000 times with seeded randomness.",
          "从状态 A 出发，智能体可以向右，以奖励 0 结束回合；也可以向左到状态 B，奖励为 0。B 有 10 个动作，每个都以服从均值 −0.1、标准差 1 的正态分布的奖励结束回合。因此向左平均价值为 −0.1，最佳策略总是向右。两种学习者都使用 α = 0.1 和 ε = 0.1，训练 300 个回合；每种各运行 1,000 次，随机数带种子。",
        )}
      </p>
      <Predict
        question={{ en: "Early in training, how often does Q-learning go left?", zh: "在训练早期，Q-learning 多常向左？" }}
        options={[
          { en: "About ε/2 = 5% of the time, the least ε-greedy allows", zh: "约 ε/2 = 5%，ε-贪婪允许的最小值" },
          { en: "About half the time", zh: "约一半时间" },
          { en: "Most of the time", zh: "大部分时间" },
        ]}
        answer={peakQ > 0.6 ? 2 : peakQ > 0.3 ? 1 : 0}
        explanation={{
          en: `Most of the time: in some episode ${pct(peakQ)} of the runs go left. Q-learning's target for A-left is max over B's estimates, and the largest of 10 noisy estimates is usually above their true −0.1, so going left looks better than going right until B's estimates settle. Double Q-learning keeps two tables and uses one to pick B's best action and the other to value it, which removes that bias: at most ${pct(Math.max(...res.leftDouble))} of its runs go left.`,
          zh: `大部分时间：在某个回合中，${pct(peakQ)} 的运行向左。Q-learning 对 A-向左 的目标是 B 各估计值的最大值，而 10 个带噪声估计中最大的那个通常高于它们真正的 −0.1，所以在 B 的估计稳定之前，向左看起来比向右好。双 Q 学习（Double Q-learning）维护两张表，用一张选出 B 的最佳动作，用另一张给它估值，从而消除了这一偏差：它最多只有 ${pct(Math.max(...res.leftDouble))} 的运行向左。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && (
        <>
          <label className="flex items-center gap-2 text-sm">
            {t("Actions at B", "B 的动作数")}
            <select className={selectClass} value={bActions} onChange={(e) => setBActions(Number(e.target.value))}>
              {MAX_BIAS_ACTIONS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <MaxBiasResults res={shown} bActions={bActions} />
        </>
      )}
    </div>
  );
}

/** The chart and table of the maximisation-bias runs. */
export function MaxBiasResults({ res, bActions }: { res: MaxBiasResult; bActions: number }) {
  const { t } = useT();
  const data = res.leftQ.map((q, i) => ({ episode: i + 1, q: Math.round(q * 1000) / 10, double: Math.round(res.leftDouble[i] * 1000) / 10 }));
  const rows = [
    { key: "q", name: t("Q-learning", "Q-learning"), left: res.leftQ, est: res.qALeft },
    { key: "double", name: t("Double Q-learning", "双 Q 学习"), left: res.leftDouble, est: res.doubleALeft },
  ];
  return (
    <div className="space-y-3" data-maxbias-results={bActions}>
      <div className="h-56 border border-line bg-surface/50 p-2">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }} title={t("Share of runs going left from A", "从 A 向左的运行比例")} desc={t("Percentage of 1,000 runs that go left from A in each episode, for Q-learning and Double Q-learning; the dashed line is 5%, the least an ε-greedy policy with ε = 0.1 can go left." + CHART_KEYS.en, "每个回合中 1,000 次运行里从 A 向左的百分比，Q-learning 与双 Q 学习；虚线为 5%，即 ε = 0.1 的 ε-贪婪策略向左的最小比例。" + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
            <XAxis dataKey="episode" stroke="var(--muted)" fontSize={11} label={{ value: t("episode", "回合"), position: "insideBottom", offset: -2, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} unit="%" stroke="var(--muted)" fontSize={11} />
            <Tooltip {...tooltipStyle} />
            <Legend wrapperStyle={{ fontSize: 11 }} itemSorter={null} />
            <ReferenceLine y={5} stroke="var(--muted)" strokeDasharray="4 4" />
            <Line type="monotone" dataKey="q" name={t("Q-learning", "Q-learning")} stroke="var(--series-1)" strokeWidth={2} dot={false} unit="%" />
            <Line type="monotone" dataKey="double" name={t("Double Q-learning", "双 Q 学习")} stroke="var(--series-4)" strokeWidth={2} dot={false} unit="%" />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="text-[12px] text-muted">{t("The dashed line is 5%, the least an ε-greedy policy with ε = 0.1 can go left.", "虚线为 5%，即 ε = 0.1 的 ε-贪婪策略向左的最小比例。")}</p>
      <table className="w-full max-w-xl border border-line font-mono text-[11.5px]" data-maxbias-table={rows.map((r) => `${pct(Math.max(...r.left))}|${pct(mean(r.left.slice(-50)))}|${r.est.toFixed(3)}`).join(";")}>
        <thead className="bg-surface text-muted">
          <tr>
            <th className="px-2 py-1 text-left font-normal">{t("algorithm", "算法")}</th>
            <th className="px-2 py-1 text-right font-normal">{t("peak share left", "向左比例峰值")}</th>
            <th className="px-2 py-1 text-right font-normal">{t("share left, last 50", "最后 50 回合向左比例")}</th>
            <th className="px-2 py-1 text-right font-normal">{t("final Q(A, left)", "最终 Q(A, 左)")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-t border-line">
              <td className="px-2 py-0.5">{r.name}</td>
              <td className="px-2 py-0.5 text-right">{pct(Math.max(...r.left))}</td>
              <td className="px-2 py-0.5 text-right">{pct(mean(r.left.slice(-50)))}</td>
              <td className="px-2 py-0.5 text-right">{r.est.toFixed(3)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-sm text-muted">
        {t(
          `With ${bActions} ${bActions === 1 ? "action" : "actions"} at B, the true value of going left is −0.1; after 300 episodes Q-learning estimates ${res.qALeft.toFixed(3)} and Double Q-learning ${res.doubleALeft.toFixed(3)}. Both start at 0, and late in training left is tried only by exploration, so neither estimate has settled. The bias is not a bug in Q-learning: the max of noisy estimates is biased upward, and the more actions B has, the further the largest estimate sits above their mean. Double Q-learning removes it at the cost of updating each table only half the time.`,
          `B 有 ${bActions} 个动作时，向左的真实价值为 −0.1；训练 300 个回合后，Q-learning 的估计为 ${res.qALeft.toFixed(3)}，双 Q 学习为 ${res.doubleALeft.toFixed(3)}。两者都从 0 开始，而在训练后期只有探索才会尝试向左，所以两个估计都尚未稳定。这一偏差并非 Q-learning 的错误：对带噪声的估计取最大值会向上偏，B 的动作越多，最大的估计就越高于它们的均值。双 Q 学习消除了这一偏差，代价是每张表只有一半时间被更新。`,
        )}
      </p>
    </div>
  );
}
