"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { ARROW, valueIteration, type Action } from "@/lib/algorithms/mdp";
import { rmaxGrid, rmaxMethodRun, RMAX_CHECK, RMAX_METHODS, RMAX_NEAR, RMAX_PROBLEMS, RMAX_SMALL, RMAX_STEPS, RMAX_VMAX, type RmaxMethod, type RmaxRow } from "@/lib/algorithms/rmax";

/** rmaxRows() (recomputed by a unit test, about 35 s). */
export const RMAX_RECORDED: RmaxRow[] = [
  { method: "qeps", near: 5, nearAt: 9250, perEpisode: 0.381, episodes: 2287.8, total: 811.3, finalRatio: 0.592, toSmall: 23 },
  { method: "qopt", near: 7, nearAt: 18750, perEpisode: 0.9, episodes: 709.1, total: 643.4, finalRatio: 0.834, toSmall: 0 },
  { method: "rmax1", near: 1, nearAt: 500, perEpisode: 0.824, episodes: 1360, total: 888.9, finalRatio: 0.664, toSmall: 5 },
  { method: "rmax3", near: 12, nearAt: 1250, perEpisode: 0.897, episodes: 1564.2, total: 1243, finalRatio: 0.887, toSmall: 2 },
  { method: "rmax10", near: 27, nearAt: 3175.9, perEpisode: 0.938, episodes: 1314.5, total: 1230.4, finalRatio: 0.982, toSmall: 0 },
  { method: "rmax30", near: 29, nearAt: 8508.6, perEpisode: 0.886, episodes: 1056.2, total: 934.6, finalRatio: 0.991, toSmall: 0 },
];

type T = (en: string, zh: string) => string;
const EXPLORER_PROBLEMS = 10;
const methodLabel = (t: T, m: RmaxMethod) => (m === "qeps" ? t("Q-learning, ε = 0.1", "Q 学习，ε = 0.1") : m === "qopt" ? t("Q-learning from Q = 1", "从 Q = 1 开始的 Q 学习") : `R-max, m = ${m.slice(4)}`);
const row = (m: RmaxMethod) => RMAX_RECORDED.find((r) => r.method === m)!;

/** R-max: optimism about untried moves, with a learned model. */
export function RmaxLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const a = row("rmax10");
  const b = row("rmax30");
  const answer = b.total > a.total * 1.05 ? 0 : b.total >= a.total * 0.95 ? 1 : 2;
  return (
    <div className="space-y-3 border-t border-line pt-4" data-rmax-lab>
      <h3 className="font-medium">{t("R-max: assume the best of every move you have not learned yet", "R-max：对每个还没学会的动作都往最好处想")}</h3>
      <p className="text-sm">
        {t(
          "ε-greedy exploration is undirected: it tries a random move now and then, wherever the agent happens to be. R-max explores on purpose. It learns a model, and it calls a state–action pair known once it has tried it m times; until then it pretends the pair leads straight to the largest return possible. Planning on that optimistic model makes the agent walk to the nearest unknown pair it can reach, try it, and replan. Once every pair it can reach is known, the optimism is gone and it simply follows the plan for the model it has learned.",
          "ε-贪婪探索是无方向的：无论智能体在哪里，它时不时随机试一个动作。R-max 有目的地探索。它学习一个模型，一个状态–动作对被尝试 m 次之后才算已知；在此之前，它假装这个动作对会直接带来可能的最大回报。在这个乐观模型上规划，会让智能体走到它能到达的最近的未知动作对，尝试它，然后重新规划。一旦它能到达的每个动作对都已知，乐观就消失了，它只需按学到的模型的规划行动。",
        )}
      </p>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `After Brafman and Tennenholtz, "R-MAX: a general polynomial time algorithm for near-optimal reinforcement learning" (IJCAI 2001). A known pair's model is the empirical distribution of its first m outcomes and is then frozen; after each step that makes a pair known, the agent replans by value iteration and acts greedily (ties in N, E, S, W order). In the paper an unknown pair leads to a fictitious state that pays R_max forever, worth R_max/(1 − γ); here the only rewards are for entering a terminal cell, so no episode earns more than ${RMAX_VMAX}, and that tighter bound is used. Q-learning uses α = 0.1. The grids: 8 × 8, 15% walls, start in the bottom-left corner, a small terminal s (+${RMAX_SMALL}) 3 moves away and B (+1) at least 10 moves away; γ = 0.95, intended move 0.8, no step reward, episodes of at most 200 steps, ${RMAX_STEPS.toLocaleString("en-US")} steps per run. On all ${RMAX_PROBLEMS} grids the optimal policy heads for B.`,
          `参照 Brafman 和 Tennenholtz 的《R-MAX: a general polynomial time algorithm for near-optimal reinforcement learning》（IJCAI 2001）。已知动作对的模型是它前 m 次结果的经验分布，此后固定不变；每当一步让某个动作对变为已知，智能体就用值迭代重新规划，然后贪婪行动（相同时按 N、E、S、W 顺序）。论文中未知动作对通向一个永远支付 R_max 的虚构状态，价值为 R_max/(1 − γ)；这里只有进入终止格才有奖励，所以任何回合的收益都不超过 ${RMAX_VMAX}，于是采用这个更紧的上界。Q 学习用 α = 0.1。网格：8 × 8，15% 墙，起点在左下角，小终止格 s（+${RMAX_SMALL}）在 3 步之外，B（+1）至少在 10 步之外；γ = 0.95，按意图移动的概率 0.8，没有步奖励，每回合最多 200 步，每次运行 ${RMAX_STEPS.toLocaleString("en-US")} 步。在全部 ${RMAX_PROBLEMS} 个网格上，最优策略都奔向 B。`,
        )}
      </p>
      <RmaxExplorer />
      <Predict
        question={{
          en: `Over ${RMAX_PROBLEMS} seeded grids and ${RMAX_STEPS.toLocaleString("en-US")} steps each, R-max with m = 30 makes sure of every move before trusting it, three times as carefully as with m = 10. Does it collect more reward in total?`,
          zh: `在 ${RMAX_PROBLEMS} 个带种子的网格上、每个 ${RMAX_STEPS.toLocaleString("en-US")} 步，m = 30 的 R-max 在信任每个动作之前都先确认清楚，谨慎程度是 m = 10 的三倍。它总共收集的奖励更多吗？`,
        }}
        options={[
          { en: "More (by more than 5%)", zh: "更多（多 5% 以上）" },
          { en: "About the same (within 5%)", zh: "差不多（相差 5% 以内）" },
          { en: "Less (by more than 5%)", zh: "更少（少 5% 以上）" },
        ]}
        answer={answer}
        explanation={{
          en: `Less: ${b.total.toFixed(1)} against ${a.total.toFixed(1)} on average. With m = 30 the greedy policy ends near-optimal in ${b.near} of ${RMAX_PROBLEMS} runs, against ${a.near}, but it gets there only at step ${Math.round(b.nearAt).toLocaleString("en-US")} on average, against ${Math.round(a.nearAt).toLocaleString("en-US")}: every extra try of a pair is a step not spent collecting reward. Trusting too soon costs too. With m = 1 one slip can be taken for the rule, and only ${row("rmax1").near} run ends near-optimal.`,
          zh: `更少：平均 ${b.total.toFixed(1)} 对 ${a.total.toFixed(1)}。m = 30 时贪婪策略在 ${RMAX_PROBLEMS} 次运行中有 ${b.near} 次最终接近最优，m = 10 为 ${a.near} 次，但它平均到第 ${Math.round(b.nearAt).toLocaleString("en-US")} 步才做到，m = 10 为第 ${Math.round(a.nearAt).toLocaleString("en-US")} 步：对一个动作对的每次额外尝试，都是没有用来收集奖励的一步。太早信任也有代价。m = 1 时一次滑动就可能被当成规律，只有 ${row("rmax1").near} 次运行最终接近最优。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <RmaxTable />}
    </div>
  );
}

export function RmaxExplorer({ initialMethod = "rmax10" as RmaxMethod, initialProblem = 0 }: { initialMethod?: RmaxMethod; initialProblem?: number }) {
  const { t } = useT();
  const [method, setMethod] = useState<RmaxMethod>(initialMethod);
  const [p, setP] = useState(initialProblem);
  const [kRaw, setKRaw] = useState(Infinity);
  const grid = useMemo(() => rmaxGrid(p), [p]);
  const run = useMemo(() => rmaxMethodRun(grid, method, p), [grid, method, p]);
  const vStar = useMemo(() => valueIteration(grid.m, 1e-10, 5000).at(-1)!.V[grid.start[0]][grid.start[1]], [grid]);
  const last = run.checkValues.length;
  const k = Math.min(kRaw, last);
  const reset = <V,>(set: (v: V) => void) => (v: V) => {
    set(v);
    setKRaw(Infinity);
  };
  const { m, start } = grid;
  const pol = k > 0 ? run.checkPolicies[k - 1] : null;
  const known = k > 0 ? run.checkKnown[k - 1] : null;
  const value = k > 0 ? run.checkValues[k - 1] : null;
  const cell = 30;
  const isR = method.startsWith("rmax");
  // the policy-value chart
  const W = 320;
  const H = 90;
  const lo = Math.min(0, ...run.checkValues);
  const y = (v: number) => H - 6 - ((v - lo) / (Math.max(vStar, ...run.checkValues) - lo || 1)) * (H - 12);
  const x = (i: number) => 4 + (i / Math.max(1, last - 1)) * (W - 8);
  return (
    <div className="space-y-2 border border-line p-3" data-rmax={`${method}|${p + 1}|${run.nearAt ?? "never"}|${run.total.toFixed(1)}|${k}|${value === null ? "-" : value.toFixed(3)}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("R-max learner", "R-max 学习者")}</span>
          <select className={`${selectClass} max-w-full`} value={method} onChange={(e) => reset(setMethod)(e.target.value as RmaxMethod)}>
            {RMAX_METHODS.map((mm) => (
              <option key={mm} value={mm}>
                {methodLabel(t, mm)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <Slider label={t("R-max grid", "R-max 网格")} value={p} min={0} max={EXPLORER_PROBLEMS - 1} onChange={reset(setP)} format={(v) => t(`${v + 1} of ${EXPLORER_PROBLEMS}`, `第 ${v + 1} 个，共 ${EXPLORER_PROBLEMS} 个`)} />
        <Slider label={t("R-max steps taken", "R-max 已走步数")} value={k} min={0} max={last} onChange={setKRaw} format={(v) => (v * RMAX_CHECK).toLocaleString("en-US")} />
      </div>
      <div className="flex flex-wrap items-start gap-4">
        <figure className="space-y-1">
          <svg viewBox={`0 0 ${m.cols * cell} ${m.rows * cell}`} className="w-full max-w-[16rem] border border-line" role="img" aria-label={t("grid with known moves and the greedy policy", "带已知动作和贪婪策略的网格")}>
            {m.cells.flatMap((rw, r) =>
              rw.map((c, col) => {
                const i = r * m.cols + col;
                const xx = col * cell;
                const yy = r * cell;
                const kn = known ? Number(known[i]) : 0;
                const fill = c.wall ? "var(--text)" : c.terminal ? (c.reward >= 1 ? "var(--solution)" : "var(--current)") : "var(--explored)";
                return (
                  <g key={i}>
                    <rect x={xx} y={yy} width={cell} height={cell} fill={c.wall || c.terminal ? fill : "var(--surface)"} stroke="var(--border)" strokeWidth={0.6} />
                    {!c.wall && !c.terminal && kn > 0 && <rect x={xx} y={yy} width={cell} height={cell} fill={fill} fillOpacity={0.15 + 0.2 * kn} />}
                    {c.terminal && (
                      <text x={xx + cell / 2} y={yy + cell / 2 + 4} fontSize={12} textAnchor="middle" fill="var(--bg)" fontWeight={700}>
                        {c.reward >= 1 ? "B" : "s"}
                      </text>
                    )}
                    {pol && pol[i] !== "." && (
                      <text x={xx + cell / 2} y={yy + cell / 2 + 5} fontSize={14} textAnchor="middle" fill="var(--text)">
                        {ARROW[pol[i] as Action]}
                      </text>
                    )}
                    {r === start[0] && col === start[1] && (
                      <text x={xx + 5} y={yy + 9} fontSize={8} textAnchor="middle" fill="var(--text)" fontWeight={700}>
                        S
                      </text>
                    )}
                  </g>
                );
              }),
            )}
          </svg>
          <figcaption className="max-w-[16rem] font-mono text-[11px] text-muted">
            {isR
              ? t("Green shade: how many of a cell's four moves are known (tried m times); arrows: the greedy policy; S: start.", "绿色深浅：一个格子的四个动作中有几个已知（已尝试 m 次）；箭头：贪婪策略；S：起点。")
              : t("Green shade: how many of a cell's four moves have been tried at least once; arrows: the greedy policy; S: start.", "绿色深浅：一个格子的四个动作中有几个至少尝试过一次；箭头：贪婪策略；S：起点。")}
          </figcaption>
        </figure>
        <figure className="min-w-0 space-y-1">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[20rem] border border-line" role="img" aria-label={t("true start value of the greedy policy over the run", "贪婪策略的真实起点值随运行的变化")}>
            <line x1={4} x2={W - 4} y1={y(vStar)} y2={y(vStar)} stroke="var(--solution)" strokeDasharray="4 3" strokeWidth={1} />
            <polyline fill="none" stroke="var(--frontier)" strokeWidth={1.5} points={run.checkValues.map((v, i) => `${x(i)},${y(v)}`).join(" ")} />
            {k > 0 && <circle cx={x(k - 1)} cy={y(run.checkValues[k - 1])} r={3} fill="var(--current)" />}
          </svg>
          <figcaption className="max-w-[20rem] font-mono text-[11px] text-muted">
            {t(`Blue: the true start value of the greedy policy every ${RMAX_CHECK} steps, by policy evaluation; dashed: V*(start) = ${vStar.toFixed(3)}; amber: the step shown.`, `蓝色：每 ${RMAX_CHECK} 步用策略评估算出的贪婪策略真实起点值；虚线：V*(start) = ${vStar.toFixed(3)}；琥珀色：当前显示的步。`)}
          </figcaption>
        </figure>
      </div>
      <p className="text-sm">
        {run.nearAt === null
          ? t(`${methodLabel(t, method)} collects ${run.total.toFixed(1)} reward in ${run.episodeRewards.length} episodes, and its greedy policy does not end within ${RMAX_NEAR} of V*(start).`, `${methodLabel(t, method)} 在 ${run.episodeRewards.length} 个回合中收集了 ${run.total.toFixed(1)} 的奖励，它的贪婪策略最终没有达到 V*(start) 的 ${RMAX_NEAR} 以内。`)
          : t(`${methodLabel(t, method)} collects ${run.total.toFixed(1)} reward in ${run.episodeRewards.length} episodes; from step ${run.nearAt.toLocaleString("en-US")} on, its greedy policy stays within ${RMAX_NEAR} of V*(start).`, `${methodLabel(t, method)} 在 ${run.episodeRewards.length} 个回合中收集了 ${run.total.toFixed(1)} 的奖励；从第 ${run.nearAt.toLocaleString("en-US")} 步起，它的贪婪策略一直在 V*(start) 的 ${RMAX_NEAR} 以内。`)}
        {isR && t(` It made ${run.knownAt.length} pairs known and replanned after each.`, `它让 ${run.knownAt.length} 个动作对变为已知，每次之后都重新规划。`)}
      </p>
    </div>
  );
}

export function RmaxTable({ rows = RMAX_RECORDED }: { rows?: RmaxRow[] }) {
  const { t } = useT();
  const best = rows.reduce((x, y) => (y.total > x.total ? y : x));
  return (
    <div className="space-y-2" data-rmax-table={rows.map((r) => `${r.method}:${r.near}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("R-max comparison table", "R-max 比较表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="min-w-36 pr-3 font-normal">{t("learner", "学习者")}</th>
              <th className="whitespace-nowrap pr-3 font-normal">{t("near-optimal runs", "接近最优的运行")}</th>
              <th className="whitespace-nowrap pr-3 font-normal">{t("from step", "起始步")}</th>
              <th className="whitespace-nowrap pr-3 font-normal">{t("total reward", "总奖励")}</th>
              <th className="whitespace-nowrap pr-3 font-normal">{t("final / V*", "最终 / V*")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.method} className="border-t border-line">
                <td className="whitespace-nowrap pr-3">{methodLabel(t, r.method)}</td>
                <td className="pr-3">{`${r.near} / ${RMAX_PROBLEMS}`}</td>
                <td className="pr-3">{r.near ? Math.round(r.nearAt).toLocaleString("en-US") : "-"}</td>
                <td className={`pr-3 ${r === best ? "font-semibold text-[var(--frontier)]" : ""}`}>{r.total.toFixed(1)}</td>
                <td className="pr-3">{r.finalRatio.toFixed(3)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Near-optimal runs: those whose greedy policy, checked every ${RMAX_CHECK} steps by policy evaluation, ends within ${RMAX_NEAR} of V*(start) and stays there; "from step" is the mean first step of that final stretch. Total reward: mean reward collected over the ${RMAX_STEPS.toLocaleString("en-US")} steps. Final / V*: the last greedy policy's true start value over V*(start), averaged. The most reward is highlighted. One run per grid, ${RMAX_PROBLEMS} grids.`,
          `接近最优的运行：每 ${RMAX_CHECK} 步用策略评估检查一次贪婪策略，最终达到 V*(start) 的 ${RMAX_NEAR} 以内并保持住的运行；“起始步”是这最后一段开始的平均步数。总奖励：${RMAX_STEPS.toLocaleString("en-US")} 步中收集的平均奖励。最终 / V*：最后的贪婪策略的真实起点值除以 V*(start) 的平均值。奖励最多者高亮显示。每个网格运行一次，共 ${RMAX_PROBLEMS} 个网格。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "ε-greedy Q-learning usually settles on the small reward beside the start: its final greedy policy heads for s in 23 of 30 runs, it ends near-optimal in 5, and its final policies are worth 0.59 of the best. Starting Q-learning at 1 makes it explore more, but its episodes are long, so it finishes the fewest and collects the least reward. R-max's choice of m is a real trade-off. m = 1 trusts a single outcome, and slips then make it wrong about moves it will never try again (1 run of 30 ends near-optimal). m = 3 and m = 10 collect about the same, the most of all, but m = 10 ends near-optimal in 27 runs against 12. m = 30 is the most reliable (29 runs) but pays for its care in reward. These counts come from one setting of the grids; we have not checked how they move with the slip rate or the distance to B.",
          "ε-贪婪 Q 学习通常停在起点旁边的小奖励上：30 次运行中有 23 次最终的贪婪策略奔向 s，只有 5 次最终接近最优，它最终策略的价值是最佳的 0.59。让 Q 学习从 1 开始会让它探索更多，但它的回合很长，所以完成的回合最少，收集的奖励也最少。R-max 的 m 是一个真正的权衡。m = 1 只信任一次结果，于是滑动会让它对那些再也不会去试的动作判断错误（30 次中只有 1 次最终接近最优）。m = 3 和 m = 10 收集的奖励差不多，是所有方法中最多的，但 m = 10 有 27 次最终接近最优，m = 3 只有 12 次。m = 30 最可靠（29 次），但它的谨慎要用奖励来付。这些数字来自一种网格设置；我们没有检查它们如何随滑动率或到 B 的距离变化。",
        )}
      </p>
    </div>
  );
}
