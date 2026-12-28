"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { CLIFF_EPSILONS, cliffComparison, cliffNStep, cliffSweep, type CliffRun, type QTable, type QTransition } from "@/lib/algorithms/rl";
import { TraceBlock } from "./TraceLab";
import type { Action } from "@/lib/algorithms/mdp";
import type { GridMDP } from "@/lib/algorithms/mdp";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { btnActive, buttonClass, selectClass } from "@/components/simulation/Controls";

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

/** SARSA, Expected SARSA and Q-learning on a cliff walk: same grid, settings and seed, computed in the browser. */
export function CliffLab() {
  const { t } = useT();
  const { m, q, sarsa } = useMemo(() => cliffComparison(1, 500, 0.1, 0.5), []);
  const [revealed, setRevealed] = useState(false);
  const [epsilon, setEpsilon] = useState(0.1);
  const [decay, setDecay] = useState(false);
  const run = useMemo(() => (revealed ? cliffComparison(1, 500, epsilon, 0.5, decay) : null), [revealed, epsilon, decay]);
  const sweep = useMemo(() => (revealed ? cliffSweep(1) : null), [revealed]);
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
      {run && sweep && (
        <>
          <div className="flex flex-wrap items-center gap-4 text-sm" data-cliff-controls>
            <label className="flex items-center gap-2">
              {t("Exploration ε", "探索率 ε")}
              <select className={selectClass} value={epsilon} onChange={(e) => setEpsilon(Number(e.target.value))}>
                {CLIFF_EPSILONS.map((e) => (
                  <option key={e} value={e}>
                    {e}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={decay} onChange={(e) => setDecay(e.target.checked)} />
              {t("ε falls to 0 over the episodes", "ε 在各回合中逐渐降到 0")}
            </label>
          </div>
          <CliffResults m={run.m} q={run.q} sarsa={run.sarsa} expected={run.expected} epsilon={epsilon} decay={decay} />
          <CliffSweepView rows={sweep} />
          <NStepBlock />
          <TraceBlock />
        </>
      )}
    </div>
  );
}

/** Whether a greedy path keeps to the row next to the cliff (it never climbs above it). */
const alongEdge = (m: GridMDP, run: CliffRun) => run.path.every(([r]) => r >= m.rows - 2);

/** Whether a greedy path ends on the goal (it can also loop, or end in the cliff). */
const reachesGoal = (m: GridMDP, run: CliffRun) => {
  const [r, c] = run.path.at(-1)!;
  return m.cells[r][c].terminal && m.cells[r][c].reward >= 0;
};

/** The highest action value of each cell, max_a Q(s, a). */
const stateValue = (Q: QTable, r: number, c: number) => Math.max(...Object.values(Q[`${r},${c}`]));

/** max_a Q(s, a) per cell as a one-hue scale: the lower the value, the stronger the colour. */
export function ValueGrid({ m, run, label, low }: { m: GridMDP; run: CliffRun; label: string; low: number }) {
  const S = 30;
  return (
    <figure className="space-y-1">
      <svg width={m.cols * S} height={m.rows * S} role="img" aria-label={label} className="max-w-full" data-cliff-values={m.cells[m.rows - 2].map((_, c) => Math.round(stateValue(run.Q, m.rows - 2, c))).join(",")}>
        {m.cells.map((row, r) =>
          row.map((cell, c) => {
            const v = stateValue(run.Q, r, c);
            const share = cell.terminal ? 0 : Math.min(1, v / low);
            return (
              <g key={`${r},${c}`}>
                <rect x={c * S + 1} y={r * S + 1} width={S - 2} height={S - 2} rx={2} fill={cell.terminal && cell.reward < 0 ? "color-mix(in srgb, var(--error) 45%, var(--surface))" : cell.terminal ? "var(--solution)" : `color-mix(in srgb, var(--series-1) ${Math.round(10 + 70 * share)}%, var(--surface))`} stroke="var(--border)" />
                {!cell.terminal && (
                  <text x={c * S + S / 2} y={r * S + S / 2 + 3.5} textAnchor="middle" fontSize={10} fill="var(--text)" className="font-mono">
                    {Math.round(v)}
                  </text>
                )}
              </g>
            );
          }),
        )}
      </svg>
      <figcaption className="text-[12px] text-muted">{label}</figcaption>
    </figure>
  );
}

/** The paths, chart and table of the comparison, shown after the prediction. */
export function CliffResults({ m, q, sarsa, expected, epsilon, decay, initialView = "paths" }: { m: GridMDP; q: CliffRun; sarsa: CliffRun; expected: CliffRun; epsilon: number; decay: boolean; initialView?: "paths" | "values" }) {
  const { t } = useT();
  const data = q.curve.map((v, i) => ({ episode: i + 1, q: Math.round(v * 10) / 10, sarsa: Math.round(sarsa.curve[i] * 10) / 10, expected: Math.round(expected.curve[i] * 10) / 10 })).filter((_, i) => i % 5 === 4);
  // the axis runs from 0 down to the lowest point, in whole steps of 25
  const low = Math.floor(Math.min(...data.map((d) => Math.min(d.q, d.sarsa, d.expected))) / 25) * 25;
  const ticks = Array.from({ length: -low / 25 + 1 }, (_, k) => low + 25 * k);
  const runs = [
    { key: "q", name: t("Q-learning", "Q-learning"), run: q, color: "var(--series-1)" },
    { key: "sarsa", name: t("SARSA", "SARSA"), run: sarsa, color: "var(--series-2)" },
    { key: "expected", name: t("Expected SARSA", "期望 SARSA"), run: expected, color: "var(--series-3)" },
  ] as const;
  const [view, setView] = useState<"paths" | "values">(initialView);
  // one colour scale for all three value grids, so they can be compared
  const lowValue = Math.min(...runs.flatMap((r) => m.cells.flatMap((row, i) => row.map((cell, c) => (cell.terminal ? 0 : stateValue(r.run.Q, i, c))))));
  const setting = decay ? t(`ε falling from ${epsilon} to 0`, `ε 从 ${epsilon} 降到 0`) : `ε = ${epsilon}`;
  return (
    <div className="space-y-3" data-cliff-results={`${epsilon}|${decay ? 1 : 0}`}>
      <div className="flex gap-2" role="group" aria-label={t("What the grids show", "网格显示的内容")}>
        <button className={view === "paths" ? btnActive : buttonClass} aria-pressed={view === "paths"} onClick={() => setView("paths")}>
          {t("Greedy paths", "贪婪路径")}
        </button>
        <button className={view === "values" ? btnActive : buttonClass} aria-pressed={view === "values"} onClick={() => setView("values")}>
          {t("Values max Q(s, a)", "值 max Q(s, a)")}
        </button>
      </div>
      {view === "values" && (
        <div className="space-y-2" data-cliff-valueview>
          <div className="flex flex-wrap gap-6">
            {runs.map((r) => (
              <ValueGrid key={r.key} m={m} run={r.run} low={lowValue} label={t(`${r.name}: the best action value in each cell`, `${r.name}：每个格子中最好的动作值`)} />
            ))}
          </div>
          <p className="text-[12px] text-muted">
            {t(
              "Each number is max_a Q(s, a), the learned value of the best move from that cell; the stronger the blue, the lower the value. In the row next to the cliff, Q-learning's values count the steps left on the shortest path (−1 next to the goal, −8 at the far end), because its target ignores exploration. SARSA's and Expected SARSA's values are lower over most of that row: they include the chance of a random step into the cliff, and that is why they choose to walk higher up.",
              "每个数字是 max_a Q(s, a)，即从该格子出发最好一步的学习值；蓝色越浓，值越低。在紧挨悬崖的一行，Q-learning 的值等于最短路径上剩余的步数（目标旁为 −1，最远端为 −8），因为它的目标忽略了探索。SARSA 与期望 SARSA 在这一行的大部分格子里值更低：它们包含了随机一步跌入悬崖的可能，这就是它们选择走得更高的原因。",
            )}
          </p>
        </div>
      )}
      <div className={view === "paths" ? "flex flex-wrap gap-6" : "hidden"}>
        {runs.map((r) => (
          <PathGrid
            key={r.key}
            m={m}
            run={r.run}
            color={r.color}
            label={!reachesGoal(m, r.run) ? t(`${r.name}'s greedy path: loops after ${r.run.path.length - 1} steps without reaching the goal`, `${r.name} 的贪婪路径：走 ${r.run.path.length - 1} 步后陷入循环，没有到达目标`) : alongEdge(m, r.run) ? t(`${r.name}'s greedy path: ${r.run.path.length - 1} steps, along the edge`, `${r.name} 的贪婪路径：${r.run.path.length - 1} 步，沿着悬崖边`) : t(`${r.name}'s greedy path: ${r.run.path.length - 1} steps, away from the edge`, `${r.name} 的贪婪路径：${r.run.path.length - 1} 步，远离悬崖边`)}
          />
        ))}
      </div>
      <div className="h-56 border border-line bg-surface/50 p-2">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }} title={t("Reward per episode while exploring", "探索时每回合的奖励")} desc={t(`Reward per episode of Q-learning, SARSA and Expected SARSA on the cliff, moving average over 20 episodes, for 500 episodes with ${setting}.` + CHART_KEYS.en, `悬崖上 Q-learning、SARSA 与期望 SARSA 每回合的奖励，20 个回合的移动平均，共 500 个回合，${setting}。` + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
            <XAxis dataKey="episode" stroke="var(--muted)" fontSize={11} label={{ value: t("episode", "回合"), position: "insideBottom", offset: -2, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis domain={[low, 0]} ticks={ticks} stroke="var(--muted)" fontSize={11} />
            <Tooltip {...tooltipStyle} />
            <Legend wrapperStyle={{ fontSize: 11 }} itemSorter={null} />
            {runs.map((r) => (
              <Line key={r.key} type="monotone" dataKey={r.key} name={r.name} stroke={r.color} strokeWidth={2} dot={false} />
            ))}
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
          {runs.map((r) => (
            <tr key={r.key} className="border-t border-line">
              <td className="px-2 py-0.5">{r.name}</td>
              <td className="px-2 py-0.5 text-right">{fmt1(r.run.avgLast)}</td>
              <td className="px-2 py-0.5 text-right">{r.run.falls}</td>
              <td className="px-2 py-0.5 text-right">
                {r.run.path.length - 1} {t("steps", "步")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <EpisodeReplay m={m} runs={runs.map((r) => ({ key: r.key, name: r.name, steps: r.run.last }))} />
      <p className="text-sm text-muted">
        {t(
          "Neither is simply better. Q-learning's values describe the shortest path, the best policy once exploration stops; SARSA's describe the policy it is really following, exploration included, so with ε fixed it is the safer learner. Expected SARSA averages its target over every next action the ε-greedy policy might take instead of the one it happened to pick, so a single random move no longer shakes its values.",
          "两者并无简单的优劣。Q-learning 的值描述的是最短路径，即停止探索后的最佳策略；SARSA 的值描述的是它真正在执行的策略（包括探索），因此在 ε 固定时它是更安全的学习者。期望 SARSA（Expected SARSA）把目标按 ε-贪婪策略可能采取的每个下一动作取平均，而不是只用碰巧选中的那一个，因此单次随机动作不再动摇它的值。",
        )}
      </p>
      {decay && sarsa.path.length > q.path.length && (
        <p className="text-sm" data-cliff-decay-note>
          {t(
            `With ε falling to 0, Q-learning rarely falls near the end and its shorter path pays off (${fmt1(q.avgLast)} against SARSA's ${fmt1(sarsa.avgLast)}). SARSA's greedy path is still ${sarsa.path.length - 1} steps after 500 episodes: once it stops exploring it no longer visits the edge cells, so the low values left there by earlier falls are never corrected. In theory SARSA reaches the shortest path too, but only in the limit, with ε shrinking slowly enough.`,
            `当 ε 降到 0 时，Q-learning 在后期很少掉落，它较短的路径开始得益（${fmt1(q.avgLast)}，SARSA 为 ${fmt1(sarsa.avgLast)}）。500 个回合后 SARSA 的贪婪路径仍是 ${sarsa.path.length - 1} 步：一旦停止探索，它就不再访问悬崖边的格子，之前掉落留下的低值也就永远得不到修正。理论上 SARSA 也会得到最短路径，但只是在极限情况下，并且 ε 要减小得足够慢。`,
          )}
        </p>
      )}
    </div>
  );
}

/** Reward per episode over the last 100 episodes for each method at four fixed values of ε. */
export function CliffSweepView({ rows }: { rows: { epsilon: number; q: number; sarsa: number; expected: number }[] }) {
  const { t } = useT();
  return (
    <figure className="space-y-1" data-cliff-sweep={rows.map((r) => [r.q, r.sarsa, r.expected].map(fmt1).join("|")).join(";")}>
      <figcaption className="text-sm">{t("Reward per episode over the last 100 episodes, ε fixed, seed 1. The best of each row is marked.", "最后 100 个回合中每回合的奖励，ε 固定，种子 1。每行最好的值已标出。")}</figcaption>
      <table className="w-full max-w-lg border border-line font-mono text-[11.5px]">
        <thead className="bg-surface text-muted">
          <tr>
            <th className="px-2 py-1 text-left font-normal">ε</th>
            <th className="px-2 py-1 text-right font-normal">{t("Q-learning", "Q-learning")}</th>
            <th className="px-2 py-1 text-right font-normal">{t("SARSA", "SARSA")}</th>
            <th className="px-2 py-1 text-right font-normal">{t("Expected SARSA", "期望 SARSA")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const vals = [r.q, r.sarsa, r.expected].map((v) => Math.round(v * 10) / 10);
            const best = Math.max(...vals);
            const tie = vals.every((v) => v === best);
            return (
              <tr key={r.epsilon} className="border-t border-line" data-cliff-sweep-row={r.epsilon}>
                <td className="px-2 py-0.5">{r.epsilon}</td>
                {vals.map((v, k) => (
                  <td key={k} className={`px-2 py-0.5 text-right ${!tie && v === best ? "font-semibold text-accent" : ""}`}>
                    {fmt1(v)}
                    {!tie && v === best ? " ★" : ""}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="text-[12px] text-muted">{t("At ε = 0 nothing random remains to plan around: Q-learning and Expected SARSA make exactly the same updates, and all three end on the same 9-step path along the edge. As ε grows, Q-learning loses most, because its path along the edge turns every random move there into a possible fall.", "在 ε = 0 时没有需要考虑的随机性：Q-learning 与期望 SARSA 的更新完全相同，三者最终都走同一条沿悬崖边的 9 步路径。随着 ε 增大，Q-learning 损失最大，因为它沿悬崖边的路径使那里的每个随机动作都可能导致掉落。")}</p>
    </figure>
  );
}

/** n-step SARSA on the cliff for n = 1, 2, 4, 8, behind a prediction. */
export function NStepBlock() {
  const { t } = useT();
  const rows = useMemo(() => cliffNStep(1), []);
  const [revealed, setRevealed] = useState(false);
  const best = rows.reduce((a, b) => (b.run.avgFirst > a.run.avgFirst ? b : a));
  return (
    <div className="space-y-2 border-t border-line pt-3" data-cliff-nstep>
      <h3 className="font-medium">{t("Looking further ahead: n-step SARSA", "看得更远：n 步 SARSA（n-step SARSA）")}</h3>
      <p className="text-sm">
        {t(
          "One-step SARSA moves a fall's penalty back one cell per visit. n-step SARSA waits n steps and uses all n rewards before bootstrapping, G = R₁ + γR₂ + … + γⁿ⁻¹Rₙ + γⁿ Q(Sₙ, Aₙ), so a penalty can travel n cells in one update. Same cliff, α = 0.5, ε = 0.1, seed 1.",
          "一步 SARSA 每次访问只把掉落的惩罚向后传一格。n 步 SARSA 等待 n 步，用全部 n 个奖励之后再自举，G = R₁ + γR₂ + … + γⁿ⁻¹Rₙ + γⁿ Q(Sₙ, Aₙ)，因此一次更新就能把惩罚传回 n 格。同一个悬崖，α = 0.5，ε = 0.1，种子 1。",
        )}
      </p>
      <Predict
        question={{ en: "Which n collects the most reward per episode over the first 50 episodes?", zh: "在前 50 个回合中，哪个 n 每回合得到的奖励最多？" }}
        options={rows.map((r) => ({ en: `n = ${r.n}`, zh: `n = ${r.n}` }))}
        answer={rows.indexOf(best)}
        explanation={{
          en: `n = ${best.n} (${fmt1(best.run.avgFirst)} per episode against ${fmt1(rows[0].run.avgFirst)} for n = 1). A little lookahead spreads penalties and the goal's pull back faster, so early episodes go better. Longer lookahead is not better here: with ε = 0.1 an n-step return sums n rewards that each depend on random moves, so its targets are noisier, and with α = 0.5 that noise moves the values a lot.`,
          zh: `n = ${best.n}（每回合 ${fmt1(best.run.avgFirst)}，n = 1 为 ${fmt1(rows[0].run.avgFirst)}）。稍微向前看，能更快地把惩罚和目标的吸引向后传播，因此早期回合表现更好。在这里看得更远并不更好：在 ε = 0.1 时，n 步回报把 n 个都受随机动作影响的奖励加在一起，目标噪声更大；α = 0.5 时，这些噪声会让值大幅波动。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && (
        <table className="w-full max-w-lg border border-line font-mono text-[11.5px]" data-cliff-nstep-table={rows.map((r) => `${r.n}:${fmt1(r.run.avgFirst)}|${fmt1(r.run.avgLast)}|${r.run.falls}`).join(";")}>
          <thead className="bg-surface text-muted">
            <tr>
              <th className="px-2 py-1 text-left font-normal">n</th>
              <th className="px-2 py-1 text-right font-normal">{t("reward, first 50", "前 50 回合奖励")}</th>
              <th className="px-2 py-1 text-right font-normal">{t("reward, last 100", "最后 100 回合奖励")}</th>
              <th className="px-2 py-1 text-right font-normal">{t("falls", "掉落")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.n} className="border-t border-line">
                <td className="px-2 py-0.5">{r.n}</td>
                <td className="px-2 py-0.5 text-right">{fmt1(r.run.avgFirst)}</td>
                <td className="px-2 py-0.5 text-right">{fmt1(r.run.avgLast)}</td>
                <td className="px-2 py-0.5 text-right">{r.run.falls}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

const ACTION_NAME: Record<Action, [string, string]> = { N: ["North", "北"], E: ["East", "东"], S: ["South", "南"], W: ["West", "西"] };

/** Step through every update of the last training episode, one method at a time. */
export function EpisodeReplay({ m, runs, initial = 0 }: { m: GridMDP; runs: { key: string; name: string; steps: QTransition[] }[]; initial?: number }) {
  const { t } = useT();
  const [which, setWhich] = useState(0);
  const [k, setK] = useState(initial);
  const steps = runs[which].steps;
  const step = steps[Math.min(k, steps.length - 1)];
  const S = 22;
  const f2 = (x: number) => (Math.round(x * 100) / 100).toFixed(2);
  const rule =
    runs[which].key === "q"
      ? t("target = r + max Q(s′, ·)", "目标 = r + max Q(s′, ·)")
      : runs[which].key === "sarsa"
        ? t("target = r + Q(s′, a′), a′ the next action taken", "目标 = r + Q(s′, a′)，a′ 为下一步真正采取的动作")
        : t("target = r + the ε-greedy average of Q(s′, ·)", "目标 = r + Q(s′, ·) 的 ε-贪婪平均");
  const at = (p: [number, number], q: [number, number]) => p[0] === q[0] && p[1] === q[1];
  return (
    <div className="space-y-2 border-t border-line pt-3" data-cliff-replay={`${runs[which].key}|${Math.min(k, steps.length - 1) + 1}|${steps.length}`}>
      <h3 className="font-medium">{t("Replay the last training episode", "回放最后一个训练回合")}</h3>
      <div className="flex flex-wrap items-center gap-2">
        {runs.map((r, i) => (
          <button key={r.key} className={i === which ? btnActive : buttonClass} aria-pressed={i === which} onClick={() => (setWhich(i), setK(0))}>
            {r.name}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <button className={buttonClass} onClick={() => setK((x) => Math.max(0, x - 1))} disabled={k === 0}>
          {t("◀ Previous update", "◀ 上一次更新")}
        </button>
        <button className={buttonClass} onClick={() => setK((x) => Math.min(steps.length - 1, x + 1))} disabled={k >= steps.length - 1}>
          {t("Next update ▶", "下一次更新 ▶")}
        </button>
        <label className="flex min-w-0 items-center gap-2">
          {t("Update", "更新")}
          <input type="range" min={1} max={steps.length} value={Math.min(k, steps.length - 1) + 1} onChange={(e) => setK(Number(e.target.value) - 1)} className="w-40 max-w-full" aria-label={t("Update number", "更新序号")} />
          <span className="font-mono text-[12px]">
            {Math.min(k, steps.length - 1) + 1} / {steps.length}
          </span>
        </label>
      </div>
      <div className="flex flex-wrap items-start gap-4">
        <svg width={m.cols * S} height={m.rows * S} role="img" aria-label={t(`Update ${k + 1}: from row ${step.s[0] + 1}, column ${step.s[1] + 1} to row ${step.s2[0] + 1}, column ${step.s2[1] + 1}`, `第 ${k + 1} 次更新：从第 ${step.s[0] + 1} 行第 ${step.s[1] + 1} 列到第 ${step.s2[0] + 1} 行第 ${step.s2[1] + 1} 列`)} className="max-w-full">
          {m.cells.map((row, r) =>
            row.map((cell, c) => (
              <rect
                key={`${r},${c}`}
                x={c * S + 1}
                y={r * S + 1}
                width={S - 2}
                height={S - 2}
                rx={2}
                fill={at(step.s, [r, c]) ? "var(--current)" : at(step.s2, [r, c]) ? "var(--frontier)" : cell.terminal && cell.reward < 0 ? "color-mix(in srgb, var(--error) 45%, var(--surface))" : cell.terminal ? "var(--solution)" : "var(--surface)"}
                stroke="var(--border)"
              />
            )),
          )}
        </svg>
        <dl className="grid grid-cols-[auto_auto] gap-x-3 gap-y-0.5 font-mono text-[12px]" data-cliff-replay-step={`${step.a}|${step.r}|${f2(step.target)}|${f2(step.oldQ)}|${f2(step.newQ)}`}>
          <dt className="text-muted">{t("action", "动作")}</dt>
          <dd>{t(ACTION_NAME[step.a][0], ACTION_NAME[step.a][1])}</dd>
          <dt className="text-muted">{t("reward r", "奖励 r")}</dt>
          <dd>{step.r}</dd>
          <dt className="text-muted">{t("target", "目标")}</dt>
          <dd>
            {f2(step.target)}
            {step.terminal ? t(" (terminal: r alone)", "（终止：只有 r）") : ""}
          </dd>
          <dt className="text-muted">Q(s, a)</dt>
          <dd>
            {f2(step.oldQ)} → {f2(step.newQ)}
          </dd>
        </dl>
      </div>
      <p className="text-[12px] text-muted">
        {rule}
        {t(". Amber is the cell being updated, blue the cell it moved to. With α = 0.5 each update moves Q(s, a) halfway to the target.", "。琥珀色是正在更新的格子，蓝色是它移动到的格子。α = 0.5 时，每次更新把 Q(s, a) 向目标移动一半。")}
      </p>
    </div>
  );
}
