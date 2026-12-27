"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { cliffComparison, type CliffRun } from "@/lib/algorithms/rl";
import type { GridMDP } from "@/lib/algorithms/mdp";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";

const fmt1 = (x: number) => (Math.round(x * 10) / 10).toFixed(1);

function PathGrid({ m, run, color, label }: { m: GridMDP; run: CliffRun; color: string; label: string }) {
  const S = 22;
  const on = new Set(run.path.map(([r, c]) => `${r},${c}`));
  return (
    <figure className="space-y-1">
      <svg width={m.cols * S} height={m.rows * S} role="img" aria-label={label} className="max-w-full">
        {m.cells.map((row, r) =>
          row.map((cell, c) => (
            <rect key={`${r},${c}`} x={c * S + 1} y={r * S + 1} width={S - 2} height={S - 2} rx={2} fill={cell.terminal && cell.reward < 0 ? "color-mix(in srgb, var(--error) 45%, var(--surface))" : cell.terminal ? "var(--solution)" : on.has(`${r},${c}`) ? color : "var(--surface)"} stroke="var(--border)" />
          )),
        )}
      </svg>
      <figcaption className="text-[12px] text-muted">{label}</figcaption>
    </figure>
  );
}

/** SARSA against Q-learning on a cliff walk: same grid, settings and seed, computed in the browser. */
export function CliffLab() {
  const { t } = useT();
  const { m, q, sarsa } = useMemo(() => cliffComparison(1, 500, 0.1, 0.5), []);
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="space-y-3" data-cliff={`q:${fmt1(q.avgLast)}|${q.falls}|${q.path.length - 1};sarsa:${fmt1(sarsa.avgLast)}|${sarsa.falls}|${sarsa.path.length - 1}`}>
      <p className="text-sm">
        {t(
          "A 4 × 8 cliff walk: start at the bottom left, the goal at the bottom right, and the cells between them are a cliff (−100, and the episode ends). Every step costs 1 and moves are deterministic. Q-learning and SARSA train for 500 episodes with the same α = 0.5, ε = 0.1 and seed; the only difference is the target of the update.",
          "一个 4 × 8 的悬崖行走：从左下角出发，目标在右下角，两者之间的格子是悬崖（−100，回合结束）。每步代价为 1，移动是确定的。Q-learning 和 SARSA 用相同的 α = 0.5、ε = 0.1 和种子各训练 500 个回合；唯一的区别是更新的目标。",
        )}
      </p>
      <Predict
        question={{ en: "While both still explore with ε = 0.1, which collects more reward per episode over the last 100 episodes?", zh: "在两者仍以 ε = 0.1 探索时，最后 100 个回合中哪一个每回合得到的奖励更多？" }}
        options={[{ en: "Q-learning", zh: "Q-learning" }, { en: "SARSA", zh: "SARSA" }, { en: "About the same", zh: "差不多" }]}
        answer={sarsa.avgLast > q.avgLast + 1 ? 1 : q.avgLast > sarsa.avgLast + 1 ? 0 : 2}
        explanation={{
          en: `SARSA averages ${fmt1(sarsa.avgLast)} against Q-learning's ${fmt1(q.avgLast)}. Q-learning's target assumes the greedy action next, so it learns the shortest path along the cliff edge (${q.path.length - 1} steps) and its random moves keep pushing it over (${q.falls} falls). SARSA's target uses the action it really takes, exploration included, so it learns a longer path away from the edge (${sarsa.path.length - 1} steps) and falls ${sarsa.falls} times.`,
          zh: `SARSA 平均为 ${fmt1(sarsa.avgLast)}，Q-learning 为 ${fmt1(q.avgLast)}。Q-learning 的目标假设下一步取贪婪动作，因此学到沿悬崖边的最短路径（${q.path.length - 1} 步），而随机动作不断把它推下悬崖（掉落 ${q.falls} 次）。SARSA 的目标用的是它真正采取的动作，包括探索，因此学到远离悬崖边的较长路径（${sarsa.path.length - 1} 步），掉落 ${sarsa.falls} 次。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <CliffResults m={m} q={q} sarsa={sarsa} />}
    </div>
  );
}

/** The paths, chart and table of the comparison, shown after the prediction. */
export function CliffResults({ m, q, sarsa }: { m: GridMDP; q: CliffRun; sarsa: CliffRun }) {
  const { t } = useT();
  const data = q.curve.map((v, i) => ({ episode: i + 1, q: Math.round(v * 10) / 10, sarsa: Math.round(sarsa.curve[i] * 10) / 10 })).filter((_, i) => i % 5 === 4);
  // the axis runs from 0 down to the lowest point, in whole steps of 25
  const low = Math.floor(Math.min(...data.map((d) => Math.min(d.q, d.sarsa))) / 25) * 25;
  const ticks = Array.from({ length: -low / 25 + 1 }, (_, k) => low + 25 * k);
  return (
    <div className="space-y-3" data-cliff-results>
      <div className="flex flex-wrap gap-6">
        <PathGrid m={m} run={q} color="var(--series-1)" label={t(`Q-learning's greedy path: ${q.path.length - 1} steps, along the edge`, `Q-learning 的贪婪路径：${q.path.length - 1} 步，沿着悬崖边`)} />
        <PathGrid m={m} run={sarsa} color="var(--series-2)" label={t(`SARSA's greedy path: ${sarsa.path.length - 1} steps, away from the edge`, `SARSA 的贪婪路径：${sarsa.path.length - 1} 步，远离悬崖边`)} />
      </div>
      <div className="h-56 border border-line bg-surface/50 p-2">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }} title={t("Reward per episode while exploring", "探索时每回合的奖励")} desc={t("Reward per episode of Q-learning and SARSA on the cliff, moving average over 20 episodes, for 500 episodes with ε = 0.1." + CHART_KEYS.en, "悬崖上 Q-learning 与 SARSA 每回合的奖励，20 个回合的移动平均，共 500 个回合，ε = 0.1。" + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
            <XAxis dataKey="episode" stroke="var(--muted)" fontSize={11} label={{ value: t("episode", "回合"), position: "insideBottom", offset: -2, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis domain={[low, 0]} ticks={ticks} stroke="var(--muted)" fontSize={11} />
            <Tooltip {...tooltipStyle} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Line type="monotone" dataKey="q" name={t("Q-learning", "Q-learning")} stroke="var(--series-1)" strokeWidth={2} dot={false} />
            <Line type="monotone" dataKey="sarsa" name={t("SARSA", "SARSA")} stroke="var(--series-2)" strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <table className="w-full max-w-lg border border-line font-mono text-[11.5px]" data-cliff-table>
        <thead className="bg-surface text-muted">
          <tr>
            <th className="px-2 py-1 text-left font-normal">{t("algorithm", "算法")}</th>
            <th className="px-2 py-1 text-right font-normal">{t("reward, last 100", "最后 100 回合奖励")}</th>
            <th className="px-2 py-1 text-right font-normal">{t("falls", "掉落")}</th>
            <th className="px-2 py-1 text-right font-normal">{t("greedy path", "贪婪路径")}</th>
          </tr>
        </thead>
        <tbody>
          {(
            [
              ["Q-learning", q],
              ["SARSA", sarsa],
            ] as const
          ).map(([name, r]) => (
            <tr key={name} className="border-t border-line">
              <td className="px-2 py-0.5">{name}</td>
              <td className="px-2 py-0.5 text-right">{fmt1(r.avgLast)}</td>
              <td className="px-2 py-0.5 text-right">{r.falls}</td>
              <td className="px-2 py-0.5 text-right">
                {r.path.length - 1} {t("steps", "步")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-sm text-muted">
        {t(
          "Neither is simply better. Q-learning's values describe the shortest path, the best policy once exploration stops; SARSA's describe the policy it is really following, exploration included, so with ε fixed it is the safer learner.",
          "两者并无简单的优劣。Q-learning 的值描述的是最短路径，即停止探索后的最佳策略；SARSA 的值描述的是它真正在执行的策略（包括探索），因此在 ε 固定时它是更安全的学习者。",
        )}
      </p>
    </div>
  );
}
