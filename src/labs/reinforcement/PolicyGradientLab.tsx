"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { TeX } from "@/components/mathematics/TeX";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { corridorValue, P_STAR, PG_DEFAULTS, PG_EPISODES, PG_METHODS, PG_SEED, PG_SEEDS, runPg, type PgMethod, type PgRun } from "@/lib/algorithms/reinforce";

/** Mean final π(right) and mean J of the final policy after 100, 500 and 2,000 episodes over 20 seeds; recomputed by a unit test. */
export const PG_RECORDED: Record<PgMethod, { p: number[]; value: number[] }> = {
  reinforce: { p: [0.1, 0.239, 0.473], value: [-43.82, -19.55, -12.26] },
  baseline: { p: [0.387, 0.588, 0.59], value: [-13.85, -11.79, -11.82] },
  egreedy: { p: [0.95, 0.905, 0.95], value: [-44.21, -46.11, -44.21] },
};

const EPISODES = PG_EPISODES[PG_EPISODES.length - 1];
const COLOR: Record<PgMethod, string> = { reinforce: "var(--series-1)", baseline: "var(--series-2)", egreedy: "var(--series-3)" };
const DASH: Partial<Record<PgMethod, string>> = { baseline: "5 3", egreedy: "2 3" };
const J_POINTS = [0.05, 0.25, 0.5, P_STAR, 0.75, 0.95];

/** The corridor, the value of every aliased policy, and three learners on one seeded run. */
export function PolicyGradientExplorer({ initialMethod = "baseline" as PgMethod }: { initialMethod?: PgMethod }) {
  const { t } = useT();
  const [method, setMethod] = useState<PgMethod>(initialMethod);
  const [run, setRun] = useState(0);
  const [ep, setEp] = useState(1);
  const seed = PG_SEED + run + 1;
  const runs = useMemo(() => Object.fromEntries(PG_METHODS.map((m) => [m, runPg(m, { ...PG_DEFAULTS[m], episodes: EPISODES, seed })])) as Record<PgMethod, PgRun>, [seed]);
  const name: Record<PgMethod, string> = { reinforce: t("REINFORCE", "REINFORCE"), baseline: t("REINFORCE with baseline", "带基线的 REINFORCE"), egreedy: t("ε-greedy action values", "ε-贪婪动作价值") };
  const cur = runs[method].episodes[ep - 1];
  const data = Array.from({ length: EPISODES / 20 + 1 }, (_, k) => {
    const i = Math.max(1, 20 * k);
    return { episode: i, reinforce: Number(runs.reinforce.episodes[i - 1].p.toFixed(3)), baseline: Number(runs.baseline.episodes[i - 1].p.toFixed(3)), egreedy: Number(runs.egreedy.episodes[i - 1].p.toFixed(3)) };
  });
  const cells = [t("start", "起点"), t("reversed", "反向"), t("last", "最后"), t("goal", "目标")];
  return (
    <div className="space-y-3 border border-line p-3" data-pg={`${method}|${seed}|${ep}|${cur.length}|${cur.p.toFixed(3)}|${PG_METHODS.map((m) => runs[m].p.toFixed(3)).join(",")}`}>
      <div className="flex flex-wrap gap-1 font-mono text-xs" aria-label={t("the corridor", "走廊")} role="img">
        {cells.map((c, i) => (
          <div key={i} className={`flex h-12 w-20 flex-col items-center justify-center border ${i === 3 ? "border-[var(--solution)]" : "border-line"}`}>
            <span>{c}</span>
            <span className="text-[10px] text-muted">{i === 0 ? t("left: wall", "左：撞墙") : i === 1 ? t("left ↔ right", "左右颠倒") : i === 2 ? t("right: goal", "右：目标") : "G"}</span>
          </div>
        ))}
      </div>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("value of each policy", "每个策略的价值")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="whitespace-nowrap text-left text-muted">
              <th className="pr-3 font-normal">{t("π(right) in every cell", "每格的 π(right)")}</th>
              {J_POINTS.map((p) => (
                <th key={p} className={`pr-3 font-normal ${p === P_STAR ? "text-accent" : ""}`}>
                  {p.toFixed(3)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="whitespace-nowrap border-t border-line">
              <td className="pr-3 text-muted">{t("J(p): expected return", "J(p)：期望回报")}</td>
              {J_POINTS.map((p) => (
                <td key={p} className={`pr-3 ${p === P_STAR ? "text-accent" : ""}`}>
                  {corridorValue(p).toFixed(2)}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("inspect learner", "查看学习者")}</span>
          <select className={`${selectClass} max-w-full`} value={method} onChange={(e) => setMethod(e.target.value as PgMethod)}>
            {PG_METHODS.map((m) => (
              <option key={m} value={m}>
                {name[m]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("seeded run", "带种子的运行")}</span>
          <select className={selectClass} value={run} onChange={(e) => setRun(Number(e.target.value))}>
            {Array.from({ length: PG_SEEDS }, (_, k) => (
              <option key={k} value={k}>
                {t(`run ${k + 1} (seed ${PG_SEED + k + 1})`, `第 ${k + 1} 次（种子 ${PG_SEED + k + 1}）`)}
              </option>
            ))}
          </select>
        </label>
        <div className="min-w-48 flex-1">
          <Slider label={t("episode", "回合")} value={ep} min={1} max={EPISODES} onChange={setEp} format={(v) => `${v} / ${EPISODES}`} />
        </div>
      </div>
      <p className="text-sm">
        {method === "egreedy"
          ? t(
              `Episode ${ep}: ${cur.length} steps, return ${cur.ret}. The action values are averages of the returns that followed each action; after this episode the greedy action is ${cur.p > 0.5 ? "right" : "left"}, so π(right) = ${cur.p.toFixed(3)} and the policy is worth J = ${corridorValue(cur.p).toFixed(2)}. With ε = ${PG_DEFAULTS.egreedy.epsilon} the policy can only be ${(PG_DEFAULTS.egreedy.epsilon / 2).toFixed(2)} or ${(1 - PG_DEFAULTS.egreedy.epsilon / 2).toFixed(2)}.`,
              `第 ${ep} 回合：${cur.length} 步，回报 ${cur.ret}。动作价值是每个动作之后回报的平均；这一回合之后贪婪动作是${cur.p > 0.5 ? "右" : "左"}，所以 π(right) = ${cur.p.toFixed(3)}，策略价值 J = ${corridorValue(cur.p).toFixed(2)}。ε = ${PG_DEFAULTS.egreedy.epsilon} 时策略只能是 ${(PG_DEFAULTS.egreedy.epsilon / 2).toFixed(2)} 或 ${(1 - PG_DEFAULTS.egreedy.epsilon / 2).toFixed(2)}。`,
            )
          : t(
              `Episode ${ep}: ${cur.length} steps, return ${cur.ret}. Every step's update pushes the preference for the action taken in proportion to the return that followed it${method === "baseline" ? " minus the baseline" : ""}; over the episode the preference for right changed by ${cur.dPref >= 0 ? "+" : ""}${cur.dPref.toFixed(4)}, leaving π(right) = ${cur.p.toFixed(3)}, worth J = ${corridorValue(cur.p).toFixed(2)}.`,
              `第 ${ep} 回合：${cur.length} 步，回报 ${cur.ret}。每一步的更新按其后的回报${method === "baseline" ? "减去基线" : ""}成比例地推动所选动作的偏好；整个回合中向右的偏好变化了 ${cur.dPref >= 0 ? "+" : ""}${cur.dPref.toFixed(4)}，使 π(right) = ${cur.p.toFixed(3)}，价值 J = ${corridorValue(cur.p).toFixed(2)}。`,
            )}
      </p>
      <div className="h-60 w-full">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 12, bottom: 14, left: 4 }} title={t("Probability of moving right during training", "训练中向右移动的概率")} desc={t("π(right) after each episode for REINFORCE, REINFORCE with a baseline and ε-greedy action values on the same seeded run, with the best aliased policy marked." + CHART_KEYS.en, "同一带种子运行中，REINFORCE、带基线的 REINFORCE 和 ε-贪婪动作价值在每个回合之后的 π(right)，并标出最好的混淆策略。" + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} />
            <XAxis dataKey="episode" type="number" domain={[0, EPISODES]} stroke="var(--muted)" fontSize={11} label={{ value: t("episode", "回合"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis domain={[0, 1]} stroke="var(--muted)" fontSize={11} label={{ value: t("π(right)", "π(right)"), angle: -90, position: "insideLeft", fill: "var(--muted)", fontSize: 11, dy: 20 }} />
            <Tooltip {...tooltipStyle} labelFormatter={(l) => t(`episode ${l}`, `第 ${l} 回合`)} />
            <Legend verticalAlign="top" itemSorter={null} wrapperStyle={{ fontSize: 11, paddingBottom: 6 }} formatter={(value) => <span style={{ color: "var(--text)" }}>{value}</span>} />
            <ReferenceLine y={Number(P_STAR.toFixed(3))} stroke="var(--muted)" strokeDasharray="4 4" label={{ value: t("best: 2 − √2", "最优：2 − √2"), position: "insideBottomRight", fill: "var(--muted)", fontSize: 11 }} />
            {PG_METHODS.map((m) => (
              <Line key={m} dataKey={m} name={name[m]} stroke={COLOR[m]} strokeWidth={2} strokeDasharray={DASH[m]} dot={false} isAnimationActive={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `γ = 1, reward −1 per step; every learner starts at π(right) = ${PG_DEFAULTS.reinforce.p0}; REINFORCE α = 2⁻¹³; with baseline α = 2⁻⁹ and the baseline's step 2⁻⁶; ε-greedy uses every-visit Monte Carlo averages of the returns after each action`,
          `γ = 1，每步奖励 −1；每个学习者都从 π(right) = ${PG_DEFAULTS.reinforce.p0} 开始；REINFORCE α = 2⁻¹³；带基线时 α = 2⁻⁹，基线步长 2⁻⁶；ε-贪婪使用每个动作之后回报的每次访问蒙特卡洛平均`,
        )}
      </p>
    </div>
  );
}

/** The value each method reaches over seeds and training lengths. */
export function PolicyGradientTable() {
  const { t } = useT();
  const name: Record<PgMethod, string> = { reinforce: t("REINFORCE", "REINFORCE"), baseline: t("REINFORCE with baseline", "带基线的 REINFORCE"), egreedy: t("ε-greedy action values", "ε-贪婪动作价值") };
  const R = PG_RECORDED;
  return (
    <div className="space-y-2" data-pg-table={PG_METHODS.map((m) => `${m}:${R[m].value[2]}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("policy gradient table", "策略梯度表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="min-w-36 pr-3 font-normal">{t("method", "方法")}</th>
              {PG_EPISODES.map((e) => (
                <th key={e} className="pr-3 font-normal">
                  {t(`after ${e.toLocaleString("en")} episodes: π(right) / J`, `${e.toLocaleString("en")} 回合后：π(right) / J`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PG_METHODS.map((m) => (
              <tr key={m} className="border-t border-line">
                <td className="pr-3">{name[m]}</td>
                {PG_EPISODES.map((_, i) => (
                  <td key={i} className="whitespace-nowrap pr-3">
                    {R[m].p[i]} / {R[m].value[i]}
                  </td>
                ))}
              </tr>
            ))}
            <tr className="border-t border-line text-muted">
              <td className="pr-3">{t("best aliased policy", "最好的混淆策略")}</td>
              <td className="pr-3" colSpan={PG_EPISODES.length}>
                {P_STAR.toFixed(3)} / {corridorValue(P_STAR).toFixed(2)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">{t(`means over ${PG_SEEDS} seeded runs (seeds ${PG_SEED + 1}–${PG_SEED + PG_SEEDS}); J is the exact expected return of the final policy`, `对 ${PG_SEEDS} 次带种子运行取平均（种子 ${PG_SEED + 1}–${PG_SEED + PG_SEEDS}）；J 是最终策略的精确期望回报`)}</p>
      <p className="text-sm">
        {t(
          `Action-value methods choose an action and add ε of noise, so on this corridor they can only reach π(right) = 0.95 or 0.05, worth −44.21 or −82.11; the ε-greedy learner ends at ${R.egreedy.value[2]} on average, far from the best ${corridorValue(P_STAR).toFixed(2)}. A softmax policy can represent any probability, and the policy gradient moves it straight toward the stochastic optimum. Plain REINFORCE gets there slowly (${R.reinforce.value[2]} after 2,000 episodes) because its updates are scaled by returns of −10 to −80 whose noise forces a tiny step size. Subtracting a learned baseline leaves the expected update unchanged but removes most of that noise, so a 16 times larger step is stable and the policy settles near p* within about 500 episodes (${R.baseline.value[1]}).`,
          `动作价值方法选定一个动作再加上 ε 的噪声，所以在这条走廊上只能达到 π(right) = 0.95 或 0.05，价值 −44.21 或 −82.11；ε-贪婪学习者平均停在 ${R.egreedy.value[2]}，远离最优的 ${corridorValue(P_STAR).toFixed(2)}。softmax 策略可以表示任意概率，策略梯度把它直接推向随机最优解。普通 REINFORCE 到达得很慢（2,000 回合后为 ${R.reinforce.value[2]}），因为它的更新按 −10 到 −80 的回报缩放，其噪声迫使步长很小。减去学到的基线不改变更新的期望，却去掉了大部分噪声，于是 16 倍大的步长也稳定，策略在大约 500 回合内就稳定在 p* 附近（${R.baseline.value[1]}）。`,
        )}
      </p>
    </div>
  );
}

/** Policy gradient with REINFORCE. */
export function PolicyGradientLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="space-y-3 border border-line p-3" data-pg-lab>
      <h3 className="font-medium">{t("Policy gradient: REINFORCE on a corridor that looks the same everywhere", "策略梯度（policy gradient）：在处处看起来一样的走廊上运行 REINFORCE")}</h3>
      <p className="text-sm">
        {t(
          "Value-based methods learn action values and act greedily on them. Policy-gradient methods instead adjust the policy's parameters directly, in the direction that increases the expected return. That matters when the agent cannot tell states apart. In this short corridor every cell looks identical to the agent, yet in the second cell the actions are reversed. Any deterministic policy gets stuck (always right bounces between the first two cells; always left never leaves the first), so the best the agent can do is to randomise.",
          "基于价值的方法学习动作价值并据此贪婪行动。策略梯度方法则直接沿着提高期望回报的方向调整策略参数。当智能体无法区分状态时，这一点很重要。在这条短走廊里，每一格在智能体看来都一样，但第二格的动作是颠倒的。任何确定性策略都会卡住（总是向右会在前两格之间来回；总是向左永远离不开第一格），所以智能体能做的最好的事就是随机化。",
        )}
      </p>
      <TeX block>{"\\pi(\\text{right}) = \\frac{e^{h_R}}{e^{h_L} + e^{h_R}},\\qquad h_{A_t} \\leftarrow h_{A_t} + \\alpha\\,(G_t - b)\\,\\big(1 - \\pi(A_t)\\big),\\quad h_{\\text{other}} \\leftarrow h_{\\text{other}} - \\alpha\\,(G_t - b)\\,\\pi(\\text{other})"}</TeX>
      <p className="text-sm">
        {t(
          "h_L and h_R are action preferences, G_t is the return from step t to the end of the episode, and (1 − π(A_t)) and −π(other) are the gradient of ln π(A_t) with respect to the two preferences. Plain REINFORCE uses b = 0; REINFORCE with baseline uses a learned estimate of the average return. With every step costing 1, J(p) = (2p − 4) / (p(1 − p)), which is largest at p* = 2 − √2 ≈ 0.586.",
          "h_L 和 h_R 是动作偏好，G_t 是从第 t 步到回合结束的回报，(1 − π(A_t)) 和 −π(other) 是 ln π(A_t) 对两个偏好的梯度。普通 REINFORCE 取 b = 0；带基线的 REINFORCE 用学到的平均回报估计。每步代价为 1 时，J(p) = (2p − 4) / (p(1 − p))，在 p* = 2 − √2 ≈ 0.586 处最大。",
        )}
      </p>
      <PolicyGradientExplorer />
      <Predict
        question={{
          en: "The agent must use one probability of moving right in every cell, because it cannot tell them apart. Which probability gives the highest expected return?",
          zh: "智能体无法区分各格，所以必须在每一格使用同一个向右移动的概率。哪个概率给出最高的期望回报？",
        }}
        options={[
          { en: "1: the goal is to the right", zh: "1：目标在右边" },
          { en: "0.5: with no information, flip a coin", zh: "0.5：没有信息，就抛硬币" },
          { en: "A little above one half, about 0.59", zh: "略高于一半，约 0.59" },
        ]}
        answer={P_STAR > 0.55 && P_STAR < 0.65 ? 2 : 1}
        explanation={{
          en: `About 0.59. Always right never finishes, because the reversed cell sends the agent back to the start. A fair coin is worth ${corridorValue(0.5).toFixed(2)}, but leaning right helps in the first and last cells more than it hurts in the reversed one, up to p* = 2 − √2 ≈ ${P_STAR.toFixed(3)}, worth ${corridorValue(P_STAR).toFixed(2)}.`,
          zh: `约 0.59。总是向右永远到不了终点，因为反向的那一格会把智能体送回起点。公平硬币的价值为 ${corridorValue(0.5).toFixed(2)}，但偏向右在第一格和最后一格的帮助大于在反向格的损害，直到 p* = 2 − √2 ≈ ${P_STAR.toFixed(3)}，价值 ${corridorValue(P_STAR).toFixed(2)}。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <PolicyGradientTable />}
    </div>
  );
}
