"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { SLIPPERY_CURVE_KEYS, SLIPPERY_Q0, optimisticModels, slipperyCurves, slipperyStart, type OptimisticRow, type SlipperyCurveKey } from "@/lib/algorithms/rl";

const f3 = (x: number) => x.toFixed(3);
const close = (v: number, truth: number) => Math.abs(v - truth) < 0.02;

/** Optimistic starting values for the counted model, and how the start value's error falls over episodes. */
export function OptimisticBlock() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const data = useMemo(() => (revealed ? optimisticModels() : null), [revealed]);
  // the prediction's answer needs only the q0 = 1 column, so it is computed once up front
  const answer = useMemo(() => {
    const { truth, rows } = optimisticModels([1, 2, 3, 4, 5], [1]);
    const n = rows.filter((r) => close(r.values[0], truth)).length;
    return n >= 5 ? 2 : n === 4 ? 1 : 0;
  }, []);
  return (
    <div className="space-y-2 border-t border-line pt-3" data-dyna-optimistic>
      <h3 className="font-medium">{t("Optimistic starting values: making the agent try every move", "乐观初始值（optimistic starting values）：让智能体尝试每个动作")}</h3>
      <p className="text-sm">
        {t(
          "Above, every move starts at Q = 0, and a move the agent never makes keeps that value. Starting every move at a value q₀ above all the true values makes untried moves look like the best choice, so the greedy agent goes and tries them; once tried, their values fall towards the truth. Here no true value is above 1, the goal's reward. The table compares q₀ = 0, 0.5 and 1 for the counted model, with everything else as above.",
          "上面每个动作都从 Q = 0 开始，智能体从未做过的动作一直保持这个值。如果让每个动作从一个高于所有真实值的 q₀ 开始，没试过的动作看起来就是最佳选择，贪婪的智能体会去尝试它们；一旦试过，它们的值就会降向真实值。这里没有真实值超过目标的奖励 1。表格比较计数模型在 q₀ = 0、0.5 和 1 时的结果，其余设置与上面相同。",
        )}
      </p>
      <Predict
        question={{ en: "Starting every move at 1, on how many of the five seeds does the counted model land within 0.02 of the true value?", zh: "让每个动作从 1 开始，计数模型在五个种子中的几个上与真实值相差不到 0.02？" }}
        options={[
          { en: "3 or fewer", zh: "3 个或更少" },
          { en: "4, as with q₀ = 0", zh: "4 个，与 q₀ = 0 时相同" },
          { en: "All 5", zh: "全部 5 个" },
        ]}
        answer={answer}
        explanation={{
          en: "All 5. With q₀ = 1 no move stays untried, and seed 3, which was 0.204 with q₀ = 0, lands at 0.421. The table below also shows q₀ = 0.5, which does not fix seed 3.",
          zh: "全部 5 个。q₀ = 1 时没有动作一直不被尝试，种子 3 在 q₀ = 0 时为 0.204，现在为 0.421。下面的表格还给出了 q₀ = 0.5，它没有修好种子 3。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {data && <OptimisticView truth={data.truth} topRange={data.topRange} rows={data.rows} />}
      {data && <SlipperyCurveChart />}
    </div>
  );
}

export function OptimisticView({ truth, topRange, rows, again }: { truth: number; topRange: [number, number]; rows: OptimisticRow[]; again?: number }) {
  const { t } = useT();
  const half = SLIPPERY_Q0.indexOf(0.5);
  const one = SLIPPERY_Q0.indexOf(1);
  const stuck = rows.find((r) => !close(r.values[half], truth));
  const reshuffled = useMemo(() => again ?? (stuck ? slipperyStart(stuck.seed, 50) : undefined), [again, stuck]);
  const visitsOne = rows.map((r) => r.topVisits[one]);
  return (
    <div className="space-y-2">
      <table className="w-full max-w-xl border border-line font-mono text-[11.5px]" data-dyna-optimistic-table={rows.map((r) => `${r.seed}:${r.values.map(f3).join("|")}`).join(";")}>
        <thead className="bg-surface text-muted">
          <tr>
            <th className="px-2 py-1 text-left font-normal">{t("seed", "种子")}</th>
            {SLIPPERY_Q0.map((q) => (
              <th key={q} className="px-2 py-1 text-right font-normal">
                q₀ = {q}
              </th>
            ))}
            <th className="px-2 py-1 text-right font-normal">{t("untried moves", "未尝试的动作")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.seed} className="border-t border-line">
              <td className="px-2 py-0.5">{r.seed}</td>
              {r.values.map((v, k) => (
                <td key={k} className={`px-2 py-0.5 text-right ${close(v, truth) ? "text-accent" : ""}`}>
                  {f3(v)}
                </td>
              ))}
              <td className="px-2 py-0.5 text-right">{r.untried.join(" / ")}</td>
            </tr>
          ))}
        </tbody>
        <caption className="caption-bottom pt-1 text-left font-sans text-[12px] text-muted">
          {t(
            `The counted model's start value after 300 episodes; the true value is ${f3(truth)}, and values within 0.02 of it are in the accent colour. The last column counts moves at visited cells that were never updated, for q₀ = ${SLIPPERY_Q0.join(" / ")}.`,
            `计数模型 300 个回合后的起点值；真实值为 ${f3(truth)}，与之相差不到 0.02 的值用强调色标出。最后一列是访问过的格子里从未被更新过的动作数，依次对应 q₀ = ${SLIPPERY_Q0.join(" / ")}。`,
          )}
        </caption>
      </table>
      {stuck && (
        <p className="text-sm" data-dyna-optimistic-half={stuck.seed}>
          {t(
            `Why q₀ = 0.5 is not enough: on seed ${stuck.seed} the value is ${f3(stuck.values[half])} even though every move the agent met was tried. The true values along the top route run from ${topRange[0].toFixed(2)} to ${topRange[1].toFixed(2)}, so 0.5 is below them: it is not optimistic there. The agent visited row 1, column 2 only ${stuck.topVisits[half]} times (${stuck.topVisits[one]} with q₀ = 1), so moves there were tried once or twice. A counted model of one sample says that one outcome is certain, which is no better than remembering the last outcome.`,
            `为什么 q₀ = 0.5 不够：在种子 ${stuck.seed} 上，即使智能体遇到的每个动作都试过了，值仍为 ${f3(stuck.values[half])}。上方路线的真实值从 ${topRange[0].toFixed(2)} 到 ${topRange[1].toFixed(2)}，所以 0.5 低于它们，在那里并不乐观。智能体只访问了第 1 行第 2 列 ${stuck.topVisits[half]} 次（q₀ = 1 时为 ${stuck.topVisits[one]} 次），所以那里的动作只被试了一两次。只有一个样本的计数模型会说那一个结果是确定的，这并不比只记住最后一次结果好。`,
          )}
        </p>
      )}
      {stuck && reshuffled !== undefined && (
        <p className="text-sm text-muted" data-dyna-optimistic-path>
          {t(
            `A caution about reading one seed: seed ${stuck.seed}'s failure belongs to one exploration path. Planning draws random numbers too, so with 50 planning steps instead of 20 the same seed follows a different path and lands at ${f3(reshuffled)} with q₀ = 0. What q₀ = 1 changes on every seed is the exploration itself: no move is left untried, and row 1, column 2 gets ${Math.min(...visitsOne)} to ${Math.max(...visitsOne)} visits.`,
            `解读单个种子时要小心：种子 ${stuck.seed} 的失败属于一条探索路径。规划也会抽取随机数，所以用 50 个而不是 20 个规划步时，同一个种子走上不同的路径，在 q₀ = 0 时得到 ${f3(reshuffled)}。q₀ = 1 在每个种子上改变的是探索本身：没有动作被遗漏，第 1 行第 2 列得到 ${Math.min(...visitsOne)} 到 ${Math.max(...visitsOne)} 次访问。`,
          )}
        </p>
      )}
    </div>
  );
}

const CURVE_COLOURS: Record<SlipperyCurveKey, string> = { q: "var(--series-1)", last: "var(--series-2)", counted: "var(--series-3)", optimistic: "var(--series-4)" };

export function SlipperyCurveChart() {
  const { t } = useT();
  const data = useMemo(() => slipperyCurves(), []);
  const names: Record<SlipperyCurveKey, string> = {
    q: t("Q-learning", "Q-learning"),
    last: t("Dyna-Q, last outcome", "Dyna-Q，最后一次结果"),
    counted: t("Dyna-Q, counted", "Dyna-Q，计数模型"),
    optimistic: t("Dyna-Q, counted, q₀ = 1", "Dyna-Q，计数模型，q₀ = 1"),
  };
  const end = data.at(-1)!;
  const later = data.filter((r) => r.episode >= 50).map((r) => r.last);
  const qAt50 = data.find((r) => r.episode === 50)!.q;
  return (
    <div className="space-y-1" data-dyna-curve={SLIPPERY_CURVE_KEYS.map((k) => f3(end[k])).join("|")}>
      <div className="h-56 border border-line bg-surface/50 p-2">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }} title={t("Error in the start state's value", "起点状态值的误差")} desc={t("The start state's estimated value minus its true value, in absolute terms, averaged over seeds 1–5 and plotted every 5 episodes, for Q-learning and Dyna-Q with three models in the stochastic preset." + CHART_KEYS.en, "随机预设中，Q-learning 与三种模型的 Dyna-Q 的起点估计值与真实值之差的绝对值，在种子 1–5 上取平均，每 5 个回合画一个点。" + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
            <XAxis dataKey="episode" stroke="var(--muted)" fontSize={11} label={{ value: t("episode", "回合"), position: "insideBottom", offset: -2, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis stroke="var(--muted)" fontSize={11} domain={[0, 0.5]} ticks={[0, 0.1, 0.2, 0.3, 0.4, 0.5]} />
            <Tooltip {...tooltipStyle} formatter={(v) => (typeof v === "number" ? v.toFixed(3) : String(v))} />
            <Legend wrapperStyle={{ fontSize: 11 }} itemSorter={null} />
            {SLIPPERY_CURVE_KEYS.map((k) => (
              <Line key={k} type="monotone" dataKey={k} name={names[k]} stroke={CURVE_COLOURS[k]} strokeWidth={2} dot={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="text-sm text-muted">
        {t(
          `Mean error after 300 episodes: Q-learning ${f3(end.q)}, last outcome ${f3(end.last)}, counted ${f3(end.counted)} (most of it from seed 3), counted with q₀ = 1 ${f3(end.optimistic)}, the lowest at every plotted point. The last-outcome model drops quickly at first and then stays ${Math.min(...later).toFixed(2)} to ${Math.max(...later).toFixed(2)} off from episode 50 on, too high as the table above shows. Q-learning's error is still ${qAt50.toFixed(2)} at episode 50, because the goal's reward reaches the start one real step at a time, and then falls steadily.`,
          `300 个回合后的平均误差：Q-learning ${f3(end.q)}，最后一次结果 ${f3(end.last)}，计数模型 ${f3(end.counted)}（大部分来自种子 3），q₀ = 1 的计数模型 ${f3(end.optimistic)}，它在每个画出的点上都最低。最后一次结果模型一开始下降很快，从第 50 回合起误差一直在 ${Math.min(...later).toFixed(2)} 到 ${Math.max(...later).toFixed(2)} 之间，如上表所示是偏高。Q-learning 在第 50 回合误差仍为 ${qAt50.toFixed(2)}，因为目标的奖励要一个真实步骤一个真实步骤地传回起点，之后才稳步下降。`,
        )}
      </p>
    </div>
  );
}
