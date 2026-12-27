"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { armPosterior, runBandit, THOMPSON_PRIOR_SD, type BanditStrategy } from "@/lib/algorithms/rl";

const DEFAULT_MEANS = [0.2, 0.5, 0.9, 0.4];

/** Average final regret over `runs` runs, for the defaults with a chosen noise level. */
export function averageRegret(strategy: BanditStrategy, sd: number, steps = 1000, runs = 20, seed = 1): number {
  let total = 0;
  for (let r = 0; r < runs; r++) total += runBandit({ means: DEFAULT_MEANS, sd, steps, strategy, epsilon: 0.1, c: 2, initialQ: 0, seed: seed * 1000 + r }).at(-1)!.cumulativeRegret;
  return total / runs;
}

/** Each arm's posterior over its mean in one Thompson run at time t, as numbers and as density curves. */
export function ThompsonView({ means, Q, N, sd, t: time }: { means: number[]; Q: number[]; N: number[]; sd: number; t: number }) {
  const { t } = useT();
  const post = Q.map((q, i) => armPosterior(q, N[i], sd));
  const data = useMemo(() => {
    const rows: Record<string, number>[] = [];
    for (let x = -1.5; x <= 2.5 + 1e-9; x += 0.02) {
      const row: Record<string, number> = { x: Math.round(x * 100) / 100 };
      post.forEach((p, i) => (row[`a${i}`] = Number(((1 / (p.sd * Math.sqrt(2 * Math.PI))) * Math.exp(-((x - p.mean) ** 2) / (2 * p.sd * p.sd))).toFixed(4))));
      rows.push(row);
    }
    return rows;
  }, [post]);
  const best = means.indexOf(Math.max(...means));
  return (
    <div className="space-y-2">
      <div className="max-w-full overflow-x-auto">
        <table className="whitespace-nowrap border border-line font-mono text-[11.5px]" data-thompson-post={post.map((p) => `${p.mean.toFixed(2)}±${p.sd.toFixed(2)}`).join("|")}>
          <thead className="bg-surface text-muted">
            <tr>
              <th className="px-2 py-1 text-left font-normal">{t("arm", "臂")}</th>
              <th className="px-2 py-1 font-normal">{t("true μ", "真实 μ")}</th>
              <th className="px-2 py-1 font-normal">N</th>
              <th className="px-2 py-1 font-normal">{t("sample mean", "样本均值")}</th>
              <th className="px-2 py-1 font-normal">{t("posterior mean ± sd", "后验均值 ± 标准差")}</th>
            </tr>
          </thead>
          <tbody>
            {post.map((p, i) => (
              <tr key={i} className="border-t border-line">
                <td className="px-2 py-0.5">{i + 1}</td>
                <td className="px-2 py-0.5 text-center">{means[i]}</td>
                <td className="px-2 py-0.5 text-center">{N[i]}</td>
                <td className="px-2 py-0.5 text-center">{N[i] ? Q[i].toFixed(2) : "–"}</td>
                <td className="px-2 py-0.5 text-center">
                  {p.mean.toFixed(2)} ± {p.sd.toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="h-52 border border-line bg-surface/50 p-2">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }} title={t("Thompson sampling's posteriors", "汤普森采样的后验")} desc={t(`Posterior density of each arm's mean in run 1 at t = ${time}.` + CHART_KEYS.en, `第 1 次运行在 t = ${time} 时每个臂均值的后验密度。` + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
            <XAxis dataKey="x" type="number" domain={[-1.5, 2.5]} ticks={[-1, 0, 1, 2]} stroke="var(--muted)" fontSize={11} label={{ value: t("arm mean", "臂均值"), position: "insideBottom", offset: -2, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis stroke="var(--muted)" fontSize={11} />
            <Tooltip {...tooltipStyle} formatter={(v) => (typeof v === "number" ? v.toFixed(2) : String(v))} />
            <Legend wrapperStyle={{ fontSize: 11 }} itemSorter={null} />
            {post.map((_, i) => (
              <Line key={i} type="monotone" dataKey={`a${i}`} name={t(`arm ${i + 1}`, `臂 ${i + 1}`)} stroke={`var(--series-${i + 1})`} strokeWidth={2} dot={false} isAnimationActive={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="text-sm text-muted">
        {t(
          `Each step Thompson sampling draws one plausible mean from every curve and pulls the arm whose draw is largest, so an arm is pulled about as often as it is believed to be the best. A narrow curve means many pulls: arm ${best + 1}, the best, should end up with the narrowest. Arms whose curves sit clearly below the best one's are almost never drawn highest, so they stop being pulled, and their curves stay wide. Prior: normal, mean 0, standard deviation ${THOMPSON_PRIOR_SD}; rewards are assumed normal with the known noise σ = ${sd}.`,
          `每一步，汤普森采样从每条曲线中各抽一个可能的均值，拉动抽到最大值的臂，所以一个臂被拉动的频率大致等于它被认为是最优臂的概率。曲线窄意味着拉动次数多：最优的臂 ${best + 1} 最终应该最窄。曲线明显位于最优臂左侧的臂几乎从不抽到最大值，于是不再被拉动，曲线保持很宽。先验：正态，均值 0，标准差 ${THOMPSON_PRIOR_SD}；假设奖励服从正态分布，噪声 σ = ${sd} 已知。`,
        )}
      </p>
    </div>
  );
}

export function ThompsonPredict({ children }: { children: React.ReactNode }) {
  const { t } = useT();
  const [shown, setShown] = useState(false);
  const nums = useMemo(() => (shown ? { ts1: averageRegret("thompson", 1), ucb1: averageRegret("ucb", 1), ts2: averageRegret("thompson", 2), ucb2: averageRegret("ucb", 2) } : null), [shown]);
  // the answer is fixed by the recorded comparison at σ = 2 (a unit test reruns it)
  const answer = THOMPSON_RECORDED.ts2 < THOMPSON_RECORDED.ucb2 ? 0 : 1;
  return (
    <div className="space-y-3" data-thompson>
      <Predict
        question={{ en: "Default arms, 1,000 steps, 20 runs. With reward noise σ = 1, Thompson sampling ends with less than half UCB1's regret. With σ = 2, does it still have less regret than UCB1?", zh: "默认的臂，1,000 步，20 次运行。奖励噪声 σ = 1 时，汤普森采样最终的遗憾不到 UCB1 的一半。σ = 2 时，它的遗憾仍比 UCB1 少吗？" }}
        options={[
          { en: "Yes", zh: "是" },
          { en: "No, slightly more", zh: "否，略多一些" },
        ]}
        answer={answer}
        explanation={{
          en: `No, slightly more: ${THOMPSON_RECORDED.ts2.toFixed(1)} against ${THOMPSON_RECORDED.ucb2.toFixed(1)} (with σ = 1, ${THOMPSON_RECORDED.ts1.toFixed(1)} against ${THOMPSON_RECORDED.ucb1.toFixed(1)}). With noisier rewards each posterior narrows more slowly, its standard deviation after n pulls being close to σ/√n, so Thompson sampling keeps trying the poorer arms for longer. UCB1's exploration bonus, c·√(ln t / N), does not depend on σ at all, which happens to suit it here. An average over 20 runs is itself noisy, so read the σ = 2 gap as small rather than as a ranking.`,
          zh: `否，略多一些：${THOMPSON_RECORDED.ts2.toFixed(1)} 对 ${THOMPSON_RECORDED.ucb2.toFixed(1)}（σ = 1 时为 ${THOMPSON_RECORDED.ts1.toFixed(1)} 对 ${THOMPSON_RECORDED.ucb1.toFixed(1)}）。奖励噪声越大，每个后验收窄得越慢（拉动 n 次后标准差接近 σ/√n），所以汤普森采样会更久地尝试较差的臂。UCB1 的探索奖励 c·√(ln t / N) 完全不依赖 σ，在这里恰好对它有利。20 次运行的平均值本身也有噪声，所以 σ = 2 时的差距应视为很小，而不是排名。`,
        }}
        onReveal={() => setShown(true)}
      />
      {shown && nums && (
        <p className="text-sm" data-thompson-regret={[nums.ts1, nums.ucb1, nums.ts2, nums.ucb2].map((x) => x.toFixed(1)).join("|")}>
          {t(`Rerun just now: σ = 1, Thompson ${nums.ts1.toFixed(1)}, UCB1 ${nums.ucb1.toFixed(1)}; σ = 2, Thompson ${nums.ts2.toFixed(1)}, UCB1 ${nums.ucb2.toFixed(1)}. Move the noise slider above to see the curves.`, `刚刚重新运行：σ = 1 时，汤普森 ${nums.ts1.toFixed(1)}，UCB1 ${nums.ucb1.toFixed(1)}；σ = 2 时，汤普森 ${nums.ts2.toFixed(1)}，UCB1 ${nums.ucb2.toFixed(1)}。拖动上方的噪声滑块即可看到曲线。`)}
        </p>
      )}
      {shown && children}
    </div>
  );
}

/** Average final regret at the defaults, as averageRegret computes it: checked by a unit test. */
export const THOMPSON_RECORDED = { ts1: 42.8, ucb1: 93.7, ts2: 112.6, ucb2: 104.2 };
