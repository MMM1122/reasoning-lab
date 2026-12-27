"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { TeX } from "@/components/mathematics/TeX";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { AC_CRITICS, AC_DEFAULTS, AC_EPISODES, AC_METHODS, AC_SEED, AC_SEEDS, runAc, type AcCritic, type AcMethod, type AcRow, type AcRun } from "@/lib/algorithms/actorCritic";
import { corridorValue, corridorValues, P_STAR } from "@/lib/algorithms/reinforce";

/** acRow for every method; recomputed by a unit test. */
export const AC_RECORDED: AcRow[] = [
  { critic: "reinforce", p: [0.1, 0.239, 0.473], value: [-43.82, -19.55, -12.26], spread: [7.75, 1.59, 0.18] },
  { critic: "baseline", p: [0.387, 0.588, 0.59], value: [-13.85, -11.79, -11.82], spread: [1.36, 0.21, 0.2] },
  { critic: "cells", p: [0.584, 0.584, 0.584], value: [-11.69, -11.67, -11.67], spread: [0.06, 0.02, 0.02] },
  { critic: "aliased", p: [0.887, 0.999, 1], value: [-22.65, -2130.79, -152122.95], spread: [2.88, 310.61, 11638.09] },
];

const SHOWN = 500;
const COLOR: Record<AcCritic, string> = { cells: "var(--series-1)", aliased: "var(--series-2)" };
const DASH: Partial<Record<AcCritic, string>> = { aliased: "5 3" };

/** One seeded run of each critic, episode by episode. */
export function ActorCriticExplorer({ initialCritic = "cells" as AcCritic, initialEpisode = 1 }: { initialCritic?: AcCritic; initialEpisode?: number }) {
  const { t } = useT();
  const [critic, setCritic] = useState<AcCritic>(initialCritic);
  const [run, setRun] = useState(0);
  const [ep, setEp] = useState(initialEpisode);
  const seed = AC_SEED + run + 1;
  const runs = useMemo(() => Object.fromEntries(AC_CRITICS.map((c) => [c, runAc(c, { ...AC_DEFAULTS[c], episodes: SHOWN, seed })])) as Record<AcCritic, AcRun>, [seed]);
  const name: Record<AcCritic, string> = { cells: t("critic sees the cell", "评论者能看到所在格子"), aliased: t("critic sees what the actor sees", "评论者只看到行动者看到的") };
  const cur = runs[critic].episodes[ep - 1];
  const truth = corridorValues(cur.p);
  const data = Array.from({ length: SHOWN / 10 + 1 }, (_, k) => {
    const i = Math.max(1, 10 * k);
    return { episode: i, cells: Number(runs.cells.episodes[i - 1].p.toFixed(3)), aliased: Number(runs.aliased.episodes[i - 1].p.toFixed(3)) };
  });
  const cellName = [t("start", "起点"), t("reversed", "反向"), t("last", "最后")];
  return (
    <div className="space-y-3 border border-line p-3" data-ac={`${critic}|${seed}|${ep}|${cur.length}|${cur.p.toFixed(3)}|${AC_CRITICS.map((c) => runs[c].p.toFixed(3)).join(",")}`}>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("inspect critic", "查看评论者")}</span>
          <select className={`${selectClass} max-w-full`} value={critic} onChange={(e) => setCritic(e.target.value as AcCritic)}>
            {AC_CRITICS.map((c) => (
              <option key={c} value={c}>
                {name[c]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("seeded run", "带种子的运行")}</span>
          <select className={selectClass} value={run} onChange={(e) => setRun(Number(e.target.value))}>
            {Array.from({ length: AC_SEEDS }, (_, k) => (
              <option key={k} value={k}>
                {t(`run ${k + 1} (seed ${AC_SEED + k + 1})`, `第 ${k + 1} 次（种子 ${AC_SEED + k + 1}）`)}
              </option>
            ))}
          </select>
        </label>
        <div className="min-w-48 flex-1">
          <Slider label={t("episode", "回合")} value={ep} min={1} max={SHOWN} onChange={setEp} format={(v) => `${v} / ${SHOWN}`} />
        </div>
      </div>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("critic values", "评论者的价值")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="whitespace-nowrap text-left text-muted">
              <th className="pr-3 font-normal">{t("cell", "格子")}</th>
              {cellName.map((c) => (
                <th key={c} className="pr-3 font-normal">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="whitespace-nowrap border-t border-line">
              <td className="pr-3 text-muted">{t("critic's V after this episode", "本回合后评论者的 V")}</td>
              {cur.v.map((v, i) => (
                <td key={i} className="pr-3">
                  {v.toFixed(2)}
                </td>
              ))}
            </tr>
            <tr className="whitespace-nowrap border-t border-line">
              <td className="pr-3 text-muted">{t("true V of the current policy", "当前策略的真实 V")}</td>
              {truth.map((v, i) => (
                <td key={i} className="pr-3">
                  {Number.isFinite(v) ? v.toFixed(2) : "−∞"}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {t(
          `Episode ${ep}: ${cur.length} steps, mean TD error ${cur.meanDelta.toFixed(3)}, leaving π(right) = ${cur.p.toFixed(3)}, worth J = ${Number.isFinite(corridorValue(cur.p)) ? corridorValue(cur.p).toFixed(2) : "−∞"}. ${critic === "cells" ? "The critic's three values track the true values of the current policy, so the TD error says whether an action did better or worse than expected from that cell." : "The critic has one number for all three cells, so a step between cells always looks like δ = −1 and only the final step into the goal, from a value far below zero, looks good. That step is always a move right, so right keeps being reinforced."}`,
          `第 ${ep} 回合：${cur.length} 步，平均 TD 误差 ${cur.meanDelta.toFixed(3)}，之后 π(right) = ${cur.p.toFixed(3)}，价值 J = ${Number.isFinite(corridorValue(cur.p)) ? corridorValue(cur.p).toFixed(2) : "−∞"}。${critic === "cells" ? "评论者的三个价值跟踪当前策略的真实价值，所以 TD 误差表明一个动作比从该格子出发的预期更好还是更差。" : "评论者对三个格子只有一个数，所以在格子之间的一步看起来总是 δ = −1，只有从远低于零的价值进入目标的最后一步看起来是好的。那一步总是向右，所以向右不断被强化。"}`,
        )}
      </p>
      <div className="h-60 w-full">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 12, bottom: 14, left: 4 }} title={t("Probability of moving right under actor-critic", "演员-评论者下向右移动的概率")} desc={t("π(right) after each episode for actor-critic with a critic that sees the cell and with a critic that sees only what the actor sees, on the same seeded run, with the best aliased policy marked." + CHART_KEYS.en, "同一带种子运行中，评论者能看到格子与评论者只看到行动者所见两种演员-评论者在每个回合之后的 π(right)，并标出最好的混淆策略。" + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} />
            <XAxis dataKey="episode" type="number" domain={[0, SHOWN]} stroke="var(--muted)" fontSize={11} label={{ value: t("episode", "回合"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis domain={[0, 1]} stroke="var(--muted)" fontSize={11} label={{ value: t("π(right)", "π(right)"), angle: -90, position: "insideLeft", fill: "var(--muted)", fontSize: 11, dy: 20 }} />
            <Tooltip {...tooltipStyle} labelFormatter={(l) => t(`episode ${l}`, `第 ${l} 回合`)} />
            <Legend verticalAlign="top" itemSorter={null} wrapperStyle={{ fontSize: 11, paddingBottom: 6 }} formatter={(value) => <span style={{ color: "var(--text)" }}>{value}</span>} />
            <ReferenceLine y={Number(P_STAR.toFixed(3))} stroke="var(--muted)" strokeDasharray="4 4" label={{ value: t("best: 2 − √2", "最优：2 − √2"), position: "insideBottomRight", fill: "var(--muted)", fontSize: 11 }} />
            {AC_CRITICS.map((c) => (
              <Line key={c} dataKey={c} name={name[c]} stroke={COLOR[c]} strokeWidth={2} strokeDasharray={DASH[c]} dot={false} isAnimationActive={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `γ = 1, reward −1 per step, start π(right) = ${AC_DEFAULTS.cells.p0}; actor step α = 2⁻⁷, critic step 2⁻⁵, both critics start at 0; updates after every step`,
          `γ = 1，每步奖励 −1，起始 π(right) = ${AC_DEFAULTS.cells.p0}；行动者步长 α = 2⁻⁷，评论者步长 2⁻⁵，两个评论者都从 0 开始；每一步之后更新`,
        )}
      </p>
    </div>
  );
}

/** Actor-critic against REINFORCE over seeds and training lengths. */
export function ActorCriticTable({ rows = AC_RECORDED }: { rows?: AcRow[] }) {
  const { t } = useT();
  const name: Record<AcMethod, string> = { reinforce: t("REINFORCE", "REINFORCE"), baseline: t("REINFORCE with baseline", "带基线的 REINFORCE"), cells: t("actor-critic, critic sees the cell", "演员-评论者，评论者能看到格子"), aliased: t("actor-critic, critic sees what the actor sees", "演员-评论者，评论者只看到行动者所见") };
  const row = (m: AcMethod) => rows.find((r) => r.critic === m)!;
  const fmt = (x: number) => x.toLocaleString("en", { maximumFractionDigits: 2 });
  return (
    <div className="space-y-2" data-ac-table={rows.map((r) => `${r.critic}:${r.value.join("/")}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("actor-critic table", "演员-评论者表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="min-w-44 pr-3 font-normal">{t("method", "方法")}</th>
              {AC_EPISODES.map((e) => (
                <th key={e} className="min-w-36 pr-3 font-normal">
                  {t(`after ${e.toLocaleString("en")} episodes: π(right) / J (spread)`, `${e.toLocaleString("en")} 回合后：π(right) / J（离散度）`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {AC_METHODS.map((m) => (
              <tr key={m} className="border-t border-line">
                <td className="pr-3">{name[m]}</td>
                {AC_EPISODES.map((_, i) => (
                  <td key={i} className={`whitespace-nowrap pr-3 ${m === "aliased" && i > 0 ? "text-err" : ""}`}>
                    {row(m).p[i]} / {fmt(row(m).value[i])} ({fmt(row(m).spread[i])})
                  </td>
                ))}
              </tr>
            ))}
            <tr className="border-t border-line text-muted">
              <td className="pr-3">{t("best aliased policy", "最好的混淆策略")}</td>
              <td className="pr-3" colSpan={AC_EPISODES.length}>
                {P_STAR.toFixed(3)} / {corridorValue(P_STAR).toFixed(2)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `means over ${AC_SEEDS} seeded runs; spread is the standard deviation of J across runs; J is the exact expected return of the final policy; REINFORCE rows use their own table's seeds and step sizes`,
          `对 ${AC_SEEDS} 次带种子运行取平均；离散度是各次运行 J 的标准差；J 是最终策略的精确期望回报；REINFORCE 各行使用其自身表格的种子和步长`,
        )}
      </p>
      <p className="text-sm">
        {t(
          `Replacing the Monte Carlo return with the critic's one-step estimate cuts the noise again: the actor can take a step 4 times larger than REINFORCE with baseline and still sits at the best policy after only 100 episodes (${row("cells").value[0]}, spread ${row("cells").spread[0]}). The price is bias. The TD error is only as good as the critic, and a critic that cannot tell the cells apart is not just noisy but wrong in a consistent direction: it rewards the last move into the goal, which is always a move right, so π(right) climbs towards 1, where the agent bounces between the first two cells for thousands of steps (J ${fmt(row("aliased").value[2])} after 2,000 episodes). REINFORCE, whose returns are unbiased, cannot fail this way.`,
          `用评论者的一步估计替换蒙特卡洛回报，又一次减少了噪声：行动者的步长可以比带基线的 REINFORCE 大 4 倍，而且只要 100 回合就停在最优策略上（${row("cells").value[0]}，离散度 ${row("cells").spread[0]}）。代价是偏差。TD 误差的好坏取决于评论者，而无法区分格子的评论者不只是有噪声，而是朝一个固定方向出错：它奖励进入目标的最后一步，而那一步总是向右，于是 π(right) 向 1 攀升，智能体在前两格之间来回弹上几千步（2,000 回合后 J 为 ${fmt(row("aliased").value[2])}）。回报无偏的 REINFORCE 不会以这种方式失败。`,
        )}
      </p>
    </div>
  );
}

/** One-step actor-critic. */
export function ActorCriticLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const al = AC_RECORDED.find((r) => r.critic === "aliased")!;
  return (
    <div className="space-y-3 border border-line p-3" data-ac-lab>
      <h3 className="font-medium">{t("Actor-critic: a learned critic in place of the return", "演员-评论者（actor-critic）：用学到的评论者代替回报")}</h3>
      <p className="text-sm">
        {t(
          "REINFORCE waits for the end of the episode and scales each update by the whole return that followed. An actor-critic method updates after every step instead. The critic learns state values by TD(0), and the actor uses the critic's TD error, how much better the step turned out than the critic expected, in place of the return. The actor here is the same single preference as above, so it still cannot tell the cells apart. The critic is given either the cell (three values) or only what the actor sees (one value).",
          "REINFORCE 要等到回合结束，并用其后的整个回报缩放每次更新。演员-评论者方法则在每一步之后更新。评论者用 TD(0) 学习状态价值，行动者用评论者的 TD 误差（这一步比评论者预期的好多少）代替回报。这里的行动者与上面相同，只有一个偏好，所以仍然无法区分格子。评论者要么知道所在格子（三个价值），要么只看到行动者所见（一个价值）。",
        )}
      </p>
      <TeX block>{"\\delta = r + V(s') - V(s),\\qquad V(s) \\leftarrow V(s) + \\alpha_V\\,\\delta,\\qquad z \\leftarrow z + \\alpha\\,\\delta\\,\\frac{\\partial \\ln \\pi(A)}{\\partial z}"}</TeX>
      <p className="text-sm">
        {t(
          "r = −1 is the step's reward, V(goal) = 0, and γ = 1. The actor is π(right) = σ(z) for one number z, the difference of the two preferences, so ∂ ln π(A)/∂z is 1 − π(right) after a move right and −π(right) after a move left. A positive δ means the step went better than expected, so the action taken becomes more likely; a negative δ makes it less likely. Because δ looks only one step ahead, its noise is far smaller than that of a whole return, but it inherits any error in V.",
          "r = −1 是这一步的奖励，V(goal) = 0，γ = 1。行动者是 π(right) = σ(z)，z 是一个数，即两个偏好之差，所以向右之后 ∂ ln π(A)/∂z 为 1 − π(right)，向左之后为 −π(right)。δ 为正表示这一步比预期好，所选动作就变得更可能；δ 为负则使它更不可能。因为 δ 只向前看一步，它的噪声远小于整个回报，但它会继承 V 的任何误差。",
        )}
      </p>
      <ActorCriticExplorer />
      <Predict
        question={{
          en: "Over 20 seeded runs of 2,000 episodes, what happens to the actor-critic whose critic sees only what the actor sees (one value for all three cells)?",
          zh: "在 20 次各 2,000 回合的带种子运行中，评论者只看到行动者所见（三个格子一个价值）的演员-评论者会怎样？",
        }}
        options={[
          { en: "It reaches the best policy, just like the critic that sees the cell", zh: "它到达最优策略，和能看到格子的评论者一样" },
          { en: "It reaches the best policy, but more slowly", zh: "它到达最优策略，只是更慢" },
          { en: "It drifts towards always moving right and gets stuck", zh: "它漂向总是向右并卡住" },
        ]}
        answer={al.p[2] > 0.95 ? 2 : al.value[2] > -13 ? 0 : 1}
        explanation={{
          en: `π(right) averages ${al.p[1]} after 500 episodes and ${al.p[2]} after 2,000, and the policy's expected return falls to ${al.value[2].toLocaleString("en")}. With one value for every cell, every step between cells gives the same δ = −1 whichever action was taken, which averages out, while the step into the goal gives −1 − V, a large positive number once V is very negative. That step is always "right", so right is reinforced without limit.`,
          zh: `500 回合后 π(right) 平均为 ${al.p[1]}，2,000 回合后为 ${al.p[2]}，策略的期望回报跌到 ${al.value[2].toLocaleString("en")}。每个格子只有一个价值时，格子之间的每一步无论采取哪个动作都给出同样的 δ = −1，平均下来相互抵消；而进入目标的那一步给出 −1 − V，一旦 V 很负，这就是很大的正数。那一步总是"向右"，所以向右被无限强化。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <ActorCriticTable />}
    </div>
  );
}
