"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { TeX } from "@/components/mathematics/TeX";
import { buttonClass, selectClass } from "@/components/simulation/Controls";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { MOVES, PURSUIT_GAMMA, PURSUIT_LAYOUTS, pursuit, shapley } from "@/lib/algorithms/stochasticGame";
import { learn, MQ_DEFAULTS, MQ_SEED, MQ_SEEDS, type LearnResult } from "@/lib/algorithms/minimaxQ";

/** [grid, episodes, Shapley value, minimax-Q against a best responder, independent Q against a best responder, minimax-Q's mean value error]: means over states and seeds; recomputed by a unit test. */
export const MQ_RECORDED: [string, number, number, number, number, number][] = [
  ["open3", 1000, 1.974, 1.548, 1.347, 0.588],
  ["open3", 4000, 1.974, 1.966, 1.367, 0.033],
  ["open3", 16000, 1.974, 1.974, 1.367, 0.001],
  ["open4", 1000, 3.546, 1.589, 2.228, 2.13],
  ["open4", 4000, 3.546, 3.054, 2.521, 0.822],
  ["open4", 16000, 3.546, 3.458, 2.536, 0.147],
  ["pillar", 1000, 8.898, 5.184, 5.306, 5.46],
  ["pillar", 4000, 8.898, 8.694, 6.135, 2.977],
  ["pillar", 16000, 8.898, 8.889, 8.774, 1.224],
];
export const MQ_EPISODES = [1000, 4000, 16000];

const MOVE_ZH: Record<string, string> = { stay: "不动", N: "北", S: "南", E: "东", W: "西" };
const COLOR = { minimax: "var(--series-1)", independent: "var(--series-2)" };
const f3 = (x: number) => (Math.abs(x) < 5e-4 ? 0 : x).toFixed(3);

/** Train minimax-Q and independent Q-learning on the same seeded play and watch each frozen policy against a best responder. */
export function MinimaxQExplorer({ initialLayout = "open3", initialEpisodes = 1000, initialTrained = false }: { initialLayout?: string; initialEpisodes?: number; initialTrained?: boolean }) {
  const { t } = useT();
  const [layout, setLayout] = useState(initialLayout);
  const [episodes, setEpisodes] = useState(initialEpisodes);
  const [run, setRun] = useState(0);
  const key = `${layout}|${episodes}|${run}`;
  const [trained, setTrained] = useState<string | null>(initialTrained ? key : null);
  const g = useMemo(() => pursuit(PURSUIT_LAYOUTS[layout], PURSUIT_GAMMA), [layout]);
  const star = useMemo(() => shapley(g), [g]);
  const res = useMemo<{ m: LearnResult; i: LearnResult } | null>(() => {
    if (trained !== key) return null;
    const cfg = { ...MQ_DEFAULTS, episodes, every: episodes / 20, seed: MQ_SEED + 100 * run + 1 };
    return { m: learn(g, "minimax", cfg), i: learn(g, "independent", cfg) };
  }, [trained, key, g, episodes, run]);
  const shapleyMean = star.V.reduce((a, x) => a + x, 0) / star.V.length;
  const data = res ? res.m.checkpoints.map((c, k) => ({ episode: c.episode, minimax: Number(c.vsBest.toFixed(3)), independent: Number(res.i.checkpoints[k].vsBest.toFixed(3)) })) : [];
  const last = data.at(-1);
  // the corner-against-centre state of the 3 × 3 grid, or the first state elsewhere
  const s = layout === "open3" ? g.index(0, 4) : 0;
  const moveName = (m: number) => t(MOVES[m][2], `${MOVE_ZH[MOVES[m][2]]}（${MOVES[m][2]}）`);
  const layoutName: Record<string, string> = { open3: t("open 3 × 3", "空旷 3 × 3"), open4: t("open 4 × 4", "空旷 4 × 4"), pillar: t("3 × 4 with a pillar", "3 × 4，中间一根柱子") };
  const change = (f: () => void) => {
    f();
    setTrained(null);
  };
  return (
    <div className="space-y-3 border border-line p-3" data-mq={`${key}${res && last ? `|${f3(last.minimax)}/${f3(last.independent)}|${res.m.steps}` : ""}`}>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("grid", "网格")}</span>
          <select className={`${selectClass} max-w-full`} value={layout} onChange={(e) => change(() => setLayout(e.target.value))}>
            {Object.keys(PURSUIT_LAYOUTS).map((k) => (
              <option key={k} value={k}>
                {layoutName[k]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("training episodes", "训练回合数")}</span>
          <select className={selectClass} value={episodes} onChange={(e) => change(() => setEpisodes(Number(e.target.value)))}>
            {MQ_EPISODES.map((e) => (
              <option key={e} value={e}>
                {e.toLocaleString("en")}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("seeded run", "带种子的运行")}</span>
          <select className={selectClass} value={run} onChange={(e) => change(() => setRun(Number(e.target.value)))}>
            {Array.from({ length: MQ_SEEDS }, (_, k) => (
              <option key={k} value={k}>
                {t(`run ${k + 1} (seed ${MQ_SEED + 100 * k + 1})`, `第 ${k + 1} 次（种子 ${MQ_SEED + 100 * k + 1}）`)}
              </option>
            ))}
          </select>
        </label>
        <button className={buttonClass} onClick={() => setTrained(key)} disabled={trained === key}>
          {t("Train both learners", "训练两个学习者")}
        </button>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `both learners see the same seeded episodes: random start state, a chaser that moves uniformly at random, the runner exploring with ε = ${MQ_DEFAULTS.epsilon}, α = 1 / n^${MQ_DEFAULTS.decay} for the n-th update of an entry, at most ${MQ_DEFAULTS.maxSteps} steps; checkpoints freeze the policy and score it against a chaser that best-responds; 16,000 episodes on the larger grids take several seconds`,
          `两个学习者看到同样的带种子回合：随机起始状态，追捕者均匀随机移动，逃跑者以 ε = ${MQ_DEFAULTS.epsilon} 探索，某项第 n 次更新时 α = 1 / n^${MQ_DEFAULTS.decay}，每回合至多 ${MQ_DEFAULTS.maxSteps} 步；检查点冻结策略，并让一个做最优应对的追捕者来评估它；在较大网格上训练 16,000 回合需要好几秒`,
        )}
      </p>
      {res && last ? (
        <>
          <div className="h-60 w-full">
            <ResponsiveContainer>
              <LineChart data={data} margin={{ top: 8, right: 12, bottom: 14, left: 4 }} title={t("Frozen policies against a best responder during training", "训练过程中冻结策略对最优应对者的表现")} desc={t("Mean value over states of each learner's frozen policy against a best-responding chaser, at 20 checkpoints, with Shapley's value marked." + CHART_KEYS.en, "每个学习者的冻结策略面对最优应对的追捕者时的状态平均价值，共 20 个检查点，并标出 Shapley 值。" + CHART_KEYS.zh)}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} />
                <XAxis dataKey="episode" type="number" domain={[0, "dataMax"]} stroke="var(--muted)" fontSize={11} label={{ value: t("training episodes", "训练回合数"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
                <YAxis domain={[0, Math.min(10, Math.ceil(shapleyMean * 1.25))]} stroke="var(--muted)" fontSize={11} label={{ value: t("value vs best responder", "对最优应对者的价值"), angle: -90, position: "insideLeft", fill: "var(--muted)", fontSize: 11, dy: 60 }} />
                <Tooltip {...tooltipStyle} labelFormatter={(l) => t(`episode ${l}`, `第 ${l} 回合`)} />
                <Legend verticalAlign="top" itemSorter={null} wrapperStyle={{ fontSize: 11, paddingBottom: 6 }} formatter={(value) => <span style={{ color: "var(--text)" }}>{value}</span>} />
                <ReferenceLine y={Number(shapleyMean.toFixed(3))} stroke="var(--muted)" strokeDasharray="4 4" label={{ value: t("Shapley value", "Shapley 值"), position: "insideTopLeft", fill: "var(--muted)", fontSize: 11 }} />
                <Line dataKey="minimax" name={t("minimax-Q", "minimax-Q")} stroke={COLOR.minimax} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, stroke: "var(--surface)", fill: COLOR.minimax }} activeDot={{ r: 6 }} isAnimationActive={false} />
                <Line dataKey="independent" name={t("independent Q-learning", "独立 Q 学习（independent Q-learning）")} stroke={COLOR.independent} strokeWidth={2} strokeDasharray="5 3" dot={{ r: 4, strokeWidth: 2, stroke: "var(--surface)", fill: COLOR.independent }} activeDot={{ r: 6 }} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("learned strategies at one state", "某个状态上学到的策略")}>
            <table className="font-mono text-xs">
              <thead>
                <tr className="whitespace-nowrap text-left text-muted">
                  <th className="pr-3 font-normal">{t("runner's move", "逃跑者的移动")}</th>
                  <th className="pr-3 font-normal">{t("Shapley", "Shapley")}</th>
                  <th className="pr-3 font-normal">{t("minimax-Q", "minimax-Q")}</th>
                  <th className="font-normal">{t("independent Q", "独立 Q")}</th>
                </tr>
              </thead>
              <tbody>
                {g.movesA[s].map((m, a) => (
                  <tr key={m} className="whitespace-nowrap border-t border-line">
                    <td className="pr-3 text-muted">{moveName(m)}</td>
                    <td className="pr-3">{f3(star.policyA[s][a])}</td>
                    <td className="pr-3">{f3(res.m.policy[s][a])}</td>
                    <td>{f3(res.i.policy[s][a])}</td>
                  </tr>
                ))}
                <tr className="whitespace-nowrap border-t border-line">
                  <td className="pr-3 text-muted">{t("value", "价值")}</td>
                  <td className="pr-3">{f3(star.V[s])}</td>
                  <td className="pr-3">{f3(res.m.V[s])}</td>
                  <td>{f3(res.i.V[s])}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="text-sm">
            {t(
              `After ${episodes.toLocaleString("en")} episodes (${res.m.steps.toLocaleString("en")} steps), minimax-Q's frozen policy holds ${f3(last.minimax)} against a best responder and independent Q-learning's holds ${f3(last.independent)}; Shapley's guarantee is ${f3(shapleyMean)}. The table shows one state (${layout === "open3" ? "runner in a corner, chaser in the centre" : "the first state"}): independent Q-learning's value is what it expects against the random chaser it trained with, which a best responder will not deliver.`,
              `经过 ${episodes.toLocaleString("en")} 个回合（${res.m.steps.toLocaleString("en")} 步），minimax-Q 的冻结策略面对最优应对者保住 ${f3(last.minimax)}，独立 Q 学习保住 ${f3(last.independent)}；Shapley 的保证是 ${f3(shapleyMean)}。表格显示一个状态（${layout === "open3" ? "逃跑者在角落，追捕者在中央" : "第一个状态"}）：独立 Q 学习的价值是它对训练时那个随机追捕者的预期，而最优应对者不会给它这么多。`,
            )}
          </p>
        </>
      ) : (
        <p className="text-sm text-muted">{t("Press the button to train; nothing is precomputed.", "按下按钮开始训练；没有任何预先算好的结果。")}</p>
      )}
    </div>
  );
}

/** Minimax-Q against independent Q-learning over seeds and training lengths. */
export function MinimaxQTable() {
  const { t } = useT();
  const name: Record<string, string> = { open3: t("open 3 × 3", "空旷 3 × 3"), open4: t("open 4 × 4", "空旷 4 × 4"), pillar: t("3 × 4 with a pillar", "3 × 4 带柱子") };
  const row = (g: string, e: number) => MQ_RECORDED.find((r) => r[0] === g && r[1] === e)!;
  const o4 = row("open4", 1000),
    o3 = row("open3", 16000);
  return (
    <div className="space-y-2" data-mq-table={MQ_RECORDED.map((r) => `${r[0]}-${r[1]}:${r[3]}/${r[4]}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("minimax-Q against independent Q-learning", "minimax-Q 与独立 Q 学习对比")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="min-w-28 pr-3 font-normal">{t("grid", "网格")}</th>
              <th className="pr-3 font-normal">{t("episodes", "回合数")}</th>
              <th className="pr-3 font-normal">{t("Shapley value", "Shapley 值")}</th>
              <th className="pr-3 font-normal">{t("minimax-Q against a best responder", "minimax-Q 对最优应对者")}</th>
              <th className="pr-3 font-normal">{t("independent Q against a best responder", "独立 Q 对最优应对者")}</th>
              <th className="font-normal">{t("minimax-Q's mean value error", "minimax-Q 的平均价值误差")}</th>
            </tr>
          </thead>
          <tbody>
            {MQ_RECORDED.map((r) => (
              <tr key={`${r[0]}-${r[1]}`} className="border-t border-line">
                <td className="pr-3">{name[r[0]]}</td>
                <td className="pr-3">{r[1].toLocaleString("en")}</td>
                <td className="pr-3">{r[2]}</td>
                <td className={`pr-3 ${r[3] > r[4] ? "text-accent" : ""}`}>{r[3]}</td>
                <td className={`pr-3 ${r[4] > r[3] ? "text-accent" : ""}`}>{r[4]}</td>
                <td>{r[5]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(`means over states and ${MQ_SEEDS} seeded runs per row (seeds ${MQ_SEED + 1}, ${MQ_SEED + 101}, …); the better learner in each row is highlighted; value error = mean over states of |val Q(s) − V*(s)|`, `每行为对状态和 ${MQ_SEEDS} 次带种子运行的平均（种子 ${MQ_SEED + 1}、${MQ_SEED + 101}……）；每行较好的学习者已高亮；价值误差 = 对状态平均的 |val Q(s) − V*(s)|`)}
      </p>
      <p className="text-sm">
        {t(
          `With enough play, minimax-Q's frozen policy approaches Shapley's guarantee (${o3[3]} against ${o3[2]} on the 3 × 3 grid after 16,000 episodes), even though it never met a clever chaser in training: its target, the value of the next state's matrix game, does not depend on how the chaser actually played. Independent Q-learning converges instead to the values against the random chaser it trained with, and its greedy policy then suffers the same fate as the naive plan above (${o3[4]}). Early on the order can flip: after 1,000 episodes on the 4 × 4 grid independent Q-learning holds ${o4[4]} and minimax-Q only ${o4[3]}, because minimax-Q must fill in a value for every joint action, up to 25 per state instead of 5, and a half-learned matrix game can recommend poor mixtures. Minimax-Q's guarantee is a limit, reached only when every joint action is tried often enough.`,
          `有足够的对局后，minimax-Q 的冻结策略接近 Shapley 的保证（3 × 3 网格上 16,000 回合后为 ${o3[3]} 对 ${o3[2]}），尽管它在训练中从未遇到聪明的追捕者：它的目标是下一状态矩阵博弈的值，与追捕者实际怎么走无关。独立 Q 学习则收敛到对训练时那个随机追捕者的价值，于是它的贪婪策略遭遇与上面朴素计划同样的命运（${o3[4]}）。早期顺序可能颠倒：在 4 × 4 网格上训练 1,000 回合后，独立 Q 学习保住 ${o4[4]}，而 minimax-Q 只有 ${o4[3]}，因为 minimax-Q 必须为每个联合动作填上价值，每个状态多达 25 个而不是 5 个，学到一半的矩阵博弈可能推荐糟糕的混合。minimax-Q 的保证是一个极限，只有每个联合动作都被尝试足够多次时才能达到。`,
        )}
      </p>
    </div>
  );
}

/** Minimax-Q learning. */
export function MinimaxQLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const early = MQ_RECORDED.find((r) => r[0] === "open4" && r[1] === 1000)!;
  return (
    <div className="space-y-3 border border-line p-3" data-mq-lab>
      <h3 className="font-medium">{t("Minimax-Q: learning the game's values from play", "minimax-Q：从对局中学习博弈的值")}</h3>
      <p className="text-sm">
        {t(
          "Shapley's method needs the model: every reward and transition. Minimax-Q learns from experience instead, like Q-learning, but it keeps a value for every joint action (a, b) and replaces Q-learning's max over the next actions by the value of the next state's matrix game. Independent Q-learning, the obvious alternative, ignores the opponent's action and learns Q(s, a) as if the opponent were part of the environment.",
          "Shapley 的方法需要模型：每个奖励和转移。minimax-Q 则像 Q 学习一样从经验中学习，但它为每个联合动作 (a, b) 保留一个价值，并把 Q 学习中对下一步动作取的最大值换成下一状态矩阵博弈的值。显而易见的替代方案独立 Q 学习忽略对手的动作，把对手当作环境的一部分来学习 Q(s, a)。",
        )}
      </p>
      <TeX block>{"Q(s,a,b) \\leftarrow Q(s,a,b) + \\alpha \\Big[ r + \\gamma \\max_{p \\in \\Delta(A)} \\min_{b'} \\sum_{a'} p(a')\\, Q(s',a',b') - Q(s,a,b) \\Big]"}</TeX>
      <p className="text-sm">
        {t(
          "Here (a, b) are the moves just played, r the reward, s′ the next state, and the max–min term is the next state's matrix-game value, solved by the same linear program as above (0 if the runner was caught). The learner's policy at a state is the mixed strategy p of its current matrix game.",
          "其中 (a, b) 是刚刚走出的两步，r 是奖励，s′ 是下一状态，max–min 项是下一状态矩阵博弈的值，用上面同样的线性规划求解（若逃跑者被抓则为 0）。学习者在某个状态的策略是其当前矩阵博弈的混合策略 p。",
        )}
      </p>
      <MinimaxQExplorer />
      <Predict
        question={{
          en: "Both learners train for only 1,000 episodes on the open 4 × 4 grid against a random chaser, then are frozen and played against a chaser that best-responds. Which holds up better on average over ten seeded runs?",
          zh: "两个学习者都只在空旷 4 × 4 网格上对随机追捕者训练 1,000 回合，然后冻结，并与一个做最优应对的追捕者对局。在十次带种子的运行中，平均而言哪个表现更好？",
        }}
        options={[
          { en: "Minimax-Q: it plans for the worst chaser from the start", zh: "minimax-Q：它从一开始就为最坏的追捕者做打算" },
          { en: "Independent Q-learning, this early in training", zh: "在训练这么早的阶段，独立 Q 学习更好" },
          { en: "They tie: both are still close to random", zh: "打平：两者都还接近随机" },
        ]}
        answer={early[4] > early[3] ? 1 : 0}
        explanation={{
          en: `Independent Q-learning, ${early[4]} against ${early[3]}. Minimax-Q has up to five times as many entries to fill in, and its matrix games are unreliable until they are. Its advantage appears later in the table below, where it approaches the Shapley value and independent Q-learning stalls.`,
          zh: `独立 Q 学习，${early[4]} 对 ${early[3]}。minimax-Q 需要填的项多达五倍，在填满之前它的矩阵博弈并不可靠。它的优势在下表后面才出现：那时它接近 Shapley 值，而独立 Q 学习停滞不前。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <MinimaxQTable />}
    </div>
  );
}
