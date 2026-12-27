"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { ARROWS, isGoal, NAIVE_BONUS, potential, runShaping, SHAPE_ALPHA, SHAPE_EPISODES, SHAPE_EPSILON, SHAPE_GAMMA, SHAPE_MAX_STEPS, SHAPE_RECORDED, SHAPE_SEEDS, shapeGrid, SHAPINGS, step, type Cell, type Shaping } from "@/lib/algorithms/shaping";

const GRID = shapeGrid();
const OPTIMAL = GRID.dist[GRID.start[0]][GRID.start[1]];

function useShapingName() {
  const { t } = useT();
  return (k: Shaping) =>
    k === "none"
      ? t("no shaping", "不塑形")
      : k === "manhattan"
        ? t("potential, Manhattan distance", "势函数，曼哈顿距离")
        : k === "true"
          ? t("potential, true distance", "势函数，真实距离")
          : t(`naive bonus +${NAIVE_BONUS} for getting closer`, `朴素奖励：靠近一步 +${NAIVE_BONUS}`);
}

/** Pick a shaping and a seed; step through the episodes and watch the greedy policy. */
export function ShapingExplorer({ initial = "manhattan" }: { initial?: Shaping }) {
  const { t } = useT();
  const name = useShapingName();
  const [kind, setKind] = useState<Shaping>(initial);
  const [seed, setSeed] = useState(1);
  const [ep, setEp] = useState(SHAPE_EPISODES);
  const run = useMemo(() => runShaping(GRID, kind, seed, SHAPE_EPISODES, true), [kind, seed]);
  const base = useMemo(() => runShaping(GRID, "none", seed), [seed]);
  const pol = run.policies[ep - 1];
  const path: Cell[] = [GRID.start];
  for (let k = 0, s = GRID.start; k < 60 && !isGoal(GRID, s); k++) {
    s = step(GRID, s, pol[s[0] * GRID.cols + s[1]]);
    path.push(s);
  }
  const onPath = new Set(path.map(([r, c]) => `${r},${c}`));
  const reached = isGoal(GRID, path[path.length - 1]);
  const showPhi = kind === "manhattan" || kind === "true";
  const data = run.steps.map((n, k) => ({ ep: k + 1, shaped: n, none: base.steps[k] }));
  return (
    <div className="space-y-2 border border-line p-3 text-sm" data-shape={`${kind}|${seed}|${ep}|${run.steps[ep - 1]}|${reached ? path.length - 1 : "-"}|${run.optimalFrom ?? "-"}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("shaping", "塑形")}</span>
          <select className={selectClass} value={kind} onChange={(e) => setKind(e.target.value as Shaping)}>
            {SHAPINGS.map((k) => (
              <option key={k} value={k}>
                {name(k)}
              </option>
            ))}
          </select>
        </label>
        <div className="w-32">
          <Slider label={t("seed", "种子")} value={seed} min={1} max={10} onChange={setSeed} />
        </div>
        <div className="w-48">
          <Slider label={t("after episode", "第几回合后")} value={ep} min={1} max={SHAPE_EPISODES} onChange={setEp} />
        </div>
      </div>
      <div className="flex flex-wrap items-start gap-4">
        <div className="inline-grid border border-line font-mono text-[11px]" style={{ gridTemplateColumns: `repeat(${GRID.cols}, 2.5rem)` }}>
          {GRID.wall.flatMap((row, r) =>
            row.map((w, c) => {
              const goal = isGoal(GRID, [r, c]);
              const start = r === GRID.start[0] && c === GRID.start[1];
              return (
                <div key={`${r}-${c}`} className={`flex h-10 flex-col items-center justify-center border border-line/40 ${w ? "bg-muted/40" : onPath.has(`${r},${c}`) ? "bg-accent/15" : ""}`}>
                  {w ? "" : goal ? <span className="text-solution">G</span> : <span className={onPath.has(`${r},${c}`) ? "text-accent" : "text-muted"}>{start ? "S" : ""}{ARROWS[pol[r * GRID.cols + c]]}</span>}
                  {!w && !goal && showPhi && <span className="text-[9px] text-muted">{potential(GRID, kind, [r, c]).toFixed(2)}</span>}
                </div>
              );
            }),
          )}
        </div>
        <div className="max-w-sm space-y-1 font-mono text-xs">
          <div>{t(`episode ${ep}: ${run.steps[ep - 1]} steps${run.steps[ep - 1] === SHAPE_MAX_STEPS ? " (cut off)" : ""}`, `第 ${ep} 回合：${run.steps[ep - 1]} 步${run.steps[ep - 1] === SHAPE_MAX_STEPS ? "（被截断）" : ""}`)}</div>
          <div>{reached ? t(`greedy path from S: ${path.length - 1} steps (shortest ${OPTIMAL})`, `从 S 出发的贪心路径：${path.length - 1} 步（最短 ${OPTIMAL}）`) : t("greedy path from S never reaches the goal", "从 S 出发的贪心路径永远到不了目标")}</div>
          <div>{run.optimalFrom !== null ? t(`greedy policy optimal from episode ${run.optimalFrom} on`, `从第 ${run.optimalFrom} 回合起贪心策略最优`) : t(`greedy policy not optimal at episode ${SHAPE_EPISODES}`, `第 ${SHAPE_EPISODES} 回合时贪心策略不是最优`)}</div>
          {showPhi && <div className="text-muted">{t("small numbers: the potential Φ of each cell", "小数字：每格的势 Φ")}</div>}
        </div>
      </div>
      <figure className="space-y-1">
        <figcaption className="font-mono text-[11px] text-muted">{t(`steps per episode, this shaping against none (cut off at ${SHAPE_MAX_STEPS})`, `每回合步数：此塑形与不塑形对比（${SHAPE_MAX_STEPS} 步截断）`)}</figcaption>
        <div className="h-48 border border-line bg-surface/50 p-2">
          <ResponsiveContainer>
            <LineChart data={data} margin={{ top: 8, right: 16, bottom: 14, left: 0 }} title={t("Steps per episode", "每回合步数")} desc={t(`Steps taken in each of ${SHAPE_EPISODES} episodes of Q-learning on seed ${seed}, with the selected shaping and without shaping.` + CHART_KEYS.en, `种子 ${seed} 上 Q-learning 的 ${SHAPE_EPISODES} 个回合中每个回合所走的步数：所选塑形与不塑形。` + CHART_KEYS.zh)}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
              <XAxis dataKey="ep" type="number" domain={[1, SHAPE_EPISODES]} ticks={[1, 50, 100, 150, 200]} stroke="var(--muted)" fontSize={11} label={{ value: t("episode", "回合"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
              <YAxis domain={[0, SHAPE_MAX_STEPS]} stroke="var(--muted)" fontSize={11} />
              <Tooltip {...tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} itemSorter={null} />
              <Line type="linear" dataKey="shaped" name={name(kind)} stroke="var(--series-1)" strokeWidth={2} dot={false} isAnimationActive={false} />
              <Line type="linear" dataKey="none" name={name("none")} stroke="var(--series-2)" strokeWidth={2} dot={false} strokeDasharray="5 3" isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </figure>
    </div>
  );
}

/** Seeded runs per shaping (recorded; recomputed by a unit test). */
export function ShapingTable() {
  const { t } = useT();
  const name = useShapingName();
  return (
    <div className="space-y-2 overflow-x-auto" data-shape-table={SHAPE_RECORDED.map((r) => `${r.kind}:${r.first20}/${r.optimalAtEnd}/${r.medianFrom ?? "-"}`).join(";")}>
      <table className="font-mono text-xs">
        <thead>
          <tr className="text-left align-bottom text-muted">
            <th className="pr-3 font-normal">{t("shaping", "塑形")}</th>
            <th className="pr-3 font-normal">{t("steps per episode, first 20", "前 20 回合平均步数")}</th>
            <th className="pr-3 font-normal">{t(`optimal at episode ${SHAPE_EPISODES}`, `第 ${SHAPE_EPISODES} 回合时最优`)}</th>
            <th className="font-normal">{t("optimal from (median)", "从第几回合起最优（中位数）")}</th>
          </tr>
        </thead>
        <tbody>
          {SHAPE_RECORDED.map((r) => (
            <tr key={r.kind} className="border-t border-line">
              <td className="pr-3">{name(r.kind)}</td>
              <td className="pr-3">{r.first20.toFixed(1)}</td>
              <td className="pr-3">
                {r.optimalAtEnd}/{SHAPE_SEEDS}
              </td>
              <td>{r.medianFrom ?? "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="font-mono text-[11px] text-muted">{t(`${SHAPE_SEEDS} seeds; α = ${SHAPE_ALPHA}, γ = ${SHAPE_GAMMA}, ε = ${SHAPE_EPSILON}, Q starts at 0; the median is over the runs that end optimal`, `${SHAPE_SEEDS} 个种子；α = ${SHAPE_ALPHA}，γ = ${SHAPE_GAMMA}，ε = ${SHAPE_EPSILON}，Q 初值为 0；中位数只对结束时最优的运行计算`)}</p>
      <p className="text-sm">
        {t(
          "The naive bonus never produces a policy that reaches the goal: stepping away and back earns the bonus every second step, and circling is worth more than the single +1 at the goal, so the learner does exactly what it is paid for. Both potential-based versions end optimal in every run, because along any path the shaping terms add up to γ^T Φ(end) − Φ(start), the same for every way of getting from the start to the goal. The true-distance potential equals the optimal value, so it makes learning almost immediate; the Manhattan potential ignores the wall, pulls early episodes toward the wall above the goal and settles later than the runs without shaping that settle at all, but still cuts the first 20 episodes to about a third of the steps without shaping. Without shaping, 11 of 50 runs are not yet optimal after 200 episodes.",
          "朴素奖励从未产生能到达目标的策略：走开再走回来，每两步就赚一次奖励，绕圈比目标处的一次 +1 更值钱，所以学习者做的正是它被奖励去做的事。两种基于势的版本在每次运行中最终都最优，因为沿任何路径，塑形项加起来等于 γ^T Φ(终点) − Φ(起点)，从起点到目标的每种走法都相同。真实距离的势等于最优价值，所以学习几乎立刻完成；曼哈顿距离的势忽略了墙，会把早期回合拉向目标上方的墙，比不塑形且最终稳定的运行稳定得更晚，但仍把前 20 回合的步数降到不塑形时的约三分之一。不塑形时，50 次运行中有 11 次在 200 回合后仍不是最优。",
        )}
      </p>
    </div>
  );
}

export function ShapingLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="space-y-3 border-t border-line pt-4" data-shape-lab>
      <h3 className="font-medium">{t("Reward shaping: extra rewards that help, and ones that change the task", "奖励塑形（reward shaping）：有帮助的额外奖励，以及会改变任务的额外奖励")}</h3>
      <p className="text-sm">
        {t(
          `The only reward here is +1 for reaching G, so early episodes are long random walks. Shaping adds a reward F to every step during learning. Potential-based shaping uses F = γΦ(s′) − Φ(s) for a potential Φ over states; here Φ(s) = γ^(h(s) − 1), the value of reaching the goal in h(s) steps, with h the Manhattan or the true distance and Φ(G) = 0. The naive alternative pays +${NAIVE_BONUS} for any step that brings the agent closer to G by Manhattan distance. The shortest path from S takes ${OPTIMAL} steps, around the walls and in from below.`,
          `这里唯一的奖励是到达 G 时的 +1，所以早期回合都是很长的随机游走。塑形在学习时给每一步加上奖励 F。基于势的塑形（potential-based shaping）对状态上的势 Φ 使用 F = γΦ(s′) − Φ(s)；这里 Φ(s) = γ^(h(s) − 1)，即在 h(s) 步内到达目标的价值，h 取曼哈顿距离或真实距离，且 Φ(G) = 0。朴素的做法是：任何按曼哈顿距离让智能体更靠近 G 的一步都奖励 +${NAIVE_BONUS}。从 S 出发的最短路径要 ${OPTIMAL} 步，绕过墙从下方进入。`,
        )}
      </p>
      <Predict
        question={{
          en: `Does the naive +${NAIVE_BONUS} bonus for getting closer change which policy Q-learning ends up with, compared with no shaping?`,
          zh: `靠近一步就奖励 +${NAIVE_BONUS} 的朴素奖励，与不塑形相比，会改变 Q-learning 最终学到的策略吗？`,
        }}
        options={[
          { en: "No: a bonus toward the goal only speeds learning up", zh: "不会：朝向目标的奖励只会加快学习" },
          { en: "Yes: the greedy policy circles and never reaches the goal", zh: "会：贪心策略绕圈，永远到不了目标" },
          { en: "It learns the same policy, only more slowly", zh: "学到同样的策略，只是更慢" },
          { en: "It learns a longer path that still reaches the goal", zh: "学到一条更长但仍能到达目标的路径" },
        ]}
        answer={1}
        onReveal={() => setRevealed(true)}
        explanation={{
          en: `Yes: in all ${SHAPE_SEEDS} runs the final greedy policy never reaches G, and episodes run to the ${SHAPE_MAX_STEPS}-step cut-off. A loop of one step away and one step back earns +${NAIVE_BONUS} every two steps forever, worth about ${((NAIVE_BONUS * SHAPE_GAMMA) / (1 - SHAPE_GAMMA ** 2)).toFixed(1)} discounted, against at most ${(1 + NAIVE_BONUS).toFixed(1)} for stepping into the goal. The shaped task has a different optimal policy from the real one.`,
          zh: `会：在全部 ${SHAPE_SEEDS} 次运行中，最终的贪心策略都到不了 G，回合一直跑到 ${SHAPE_MAX_STEPS} 步的截断。走开一步再走回一步的循环每两步永远赚 +${NAIVE_BONUS}，折扣后约值 ${((NAIVE_BONUS * SHAPE_GAMMA) / (1 - SHAPE_GAMMA ** 2)).toFixed(1)}，而走进目标最多值 ${(1 + NAIVE_BONUS).toFixed(1)}。塑形后的任务与真实任务的最优策略不同。`,
        }}
      />
      {revealed && (
        <>
          <ShapingExplorer />
          <ShapingTable />
        </>
      )}
    </div>
  );
}
