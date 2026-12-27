"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { DYNA_PLUS_KAPPA, blockingExperiment, cliffDyna, kappaSweep, shortcutExperiment, slipperyModels, sweepingComparison, type BlockingResult, type ShortcutResult, type SlipperyRow, type SweepRow } from "@/lib/algorithms/rl";
import type { GridMDP } from "@/lib/algorithms/mdp";
import { OptimisticBlock } from "./OptimisticBlock";
import { ExploreBlock } from "./ExploreBlock";

const fmt1 = (x: number) => (Math.round(x * 10) / 10).toFixed(1);

/** Dyna-Q: Q-learning plus planning from a learned model, on the cliff and in a maze whose shortcut opens later. */
export function DynaLab() {
  const { t } = useT();
  const rows = useMemo(() => cliffDyna(1), []);
  const [revealed, setRevealed] = useState(false);
  const best = rows.reduce((a, b) => (b.run.avgFirst > a.run.avgFirst ? b : a));
  return (
    <div className="space-y-3" data-dyna>
      <p className="text-sm">
        {t(
          "Q-learning uses each real step once. Dyna-Q also remembers what each move did, a model of the environment learned from experience, and after every real step it replays some remembered moves picked at random and applies the same Q-learning update to them. This is planning with a learned model; with 0 planning steps Dyna-Q is exactly Q-learning. On the cliff, with α = 0.5, ε = 0.1 and seed 1:",
          "Q-learning 每个真实步骤只用一次。Dyna-Q 还会记住每个动作的结果，即从经验中学到的环境模型（model），并在每个真实步骤之后随机重放一些记住的动作，对它们施加同样的 Q-learning 更新。这就是用学到的模型做规划（planning）；规划步数为 0 时，Dyna-Q 就是 Q-learning。在悬崖上，α = 0.5，ε = 0.1，种子 1：",
        )}
      </p>
      <Predict
        question={{ en: "Which number of planning steps per real step collects the most reward per episode over the first 50 episodes?", zh: "每个真实步骤配多少规划步，在前 50 个回合中每回合得到的奖励最多？" }}
        options={rows.map((r) => ({ en: `${r.n}`, zh: `${r.n}` }))}
        answer={rows.indexOf(best)}
        explanation={{
          en: `${best.n} planning steps (${fmt1(best.run.avgFirst)} per episode against ${fmt1(rows[0].run.avgFirst)} with none). Replaying remembered moves spreads the cliff's penalty and the goal's pull through the table without walking there again, so early episodes go much better. More planning is not always better here: once the useful updates are done, extra replays change little, and the run-to-run noise decides the order. All of them learn the same 9-step path along the edge, because the update is still Q-learning's.`,
          zh: `${best.n} 个规划步（每回合 ${fmt1(best.run.avgFirst)}，不规划为 ${fmt1(rows[0].run.avgFirst)}）。重放记住的动作，无需再走一遍就能把悬崖的惩罚和目标的吸引传遍整张表，所以早期回合好得多。在这里规划越多并不总是越好：有用的更新做完之后，额外的重放改变不大，先后顺序由运行间的噪声决定。它们都学到同一条沿悬崖边的 9 步路径，因为更新仍然是 Q-learning 的。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && (
        <>
          <table className="w-full max-w-lg border border-line font-mono text-[11.5px]" data-dyna-table={rows.map((r) => `${r.n}:${fmt1(r.run.avgFirst)}|${fmt1(r.run.avgLast)}|${r.run.path.length - 1}`).join(";")}>
            <thead className="bg-surface text-muted">
              <tr>
                <th className="px-2 py-1 text-left font-normal">{t("planning steps", "规划步数")}</th>
                <th className="px-2 py-1 text-right font-normal">{t("reward, first 50", "前 50 回合奖励")}</th>
                <th className="px-2 py-1 text-right font-normal">{t("reward, last 100", "最后 100 回合奖励")}</th>
                <th className="px-2 py-1 text-right font-normal">{t("greedy path", "贪婪路径")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.n} className="border-t border-line">
                  <td className="px-2 py-0.5">{r.n}</td>
                  <td className="px-2 py-0.5 text-right">{fmt1(r.run.avgFirst)}</td>
                  <td className="px-2 py-0.5 text-right">{fmt1(r.run.avgLast)}</td>
                  <td className="px-2 py-0.5 text-right">
                    {r.run.path.length - 1} {t("steps", "步")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <ShortcutBlock />
          <SweepingBlock />
          <SlipperyBlock />
          <OptimisticBlock />
          <ExploreBlock />
        </>
      )}
    </div>
  );
}

function MazeGrid({ m, path, label, gap }: { m: GridMDP; path: [number, number][]; label: string; gap: [number, number] }) {
  const S = 22;
  const on = new Set(path.map(([r, c]) => `${r},${c}`));
  return (
    <figure className="space-y-1">
      <svg width={m.cols * S} height={m.rows * S} role="img" aria-label={label} className="max-w-full">
        {m.cells.map((row, r) =>
          row.map((cell, c) => (
            <rect
              key={`${r},${c}`}
              x={c * S + 1}
              y={r * S + 1}
              width={S - 2}
              height={S - 2}
              rx={2}
              fill={cell.wall ? "var(--muted)" : cell.terminal ? "var(--solution)" : on.has(`${r},${c}`) ? "var(--series-1)" : r === gap[0] && c === gap[1] ? "color-mix(in srgb, var(--current) 45%, var(--surface))" : "var(--surface)"}
              stroke="var(--border)"
            />
          )),
        )}
      </svg>
      <figcaption className="text-[12px] text-muted">{label}</figcaption>
    </figure>
  );
}

/** When the world changes: a shortcut opens after 100 episodes, and neither learner takes it. */
export function ShortcutBlock() {
  const { after, rows } = useMemo(() => {
    const plain = shortcutExperiment(1);
    return { after: plain.after, rows: [...plain.rows, ...shortcutExperiment(1, [10, 50], DYNA_PLUS_KAPPA).rows] };
  }, []);
  const kappas = useMemo(() => kappaSweep(1), []);
  const blocking = useMemo(() => blockingExperiment(1), []);
  return (
    <>
      <ShortcutView after={after} rows={rows} kappas={kappas} />
      <BlockingView after={blocking.after} rows={blocking.rows} />
    </>
  );
}

export function ShortcutView({ after, rows, kappas }: { after: GridMDP; rows: ShortcutResult[]; kappas?: { kappa: number; row: ShortcutResult }[] }) {
  const { t } = useT();
  const dyna = rows.filter((r) => !r.plus).at(-1)!;
  const plus = rows.filter((r) => r.plus);
  const reaches = (r: ShortcutResult) => {
    const [y, x] = r.path.at(-1)!;
    return after.cells[y][x].terminal;
  };
  const name = (r: ShortcutResult) => (r.n === 0 ? t("Q-learning", "Q-learning") : r.plus ? t(`Dyna-Q+, ${r.n} planning steps`, `Dyna-Q+，${r.n} 个规划步`) : t(`Dyna-Q, ${r.n} planning steps`, `Dyna-Q，${r.n} 个规划步`));
  return (
    <div className="space-y-2 border-t border-line pt-3" data-dyna-shortcut={rows.map((r) => `${r.n}${r.plus ? "+" : ""}:${r.path.length - 1}|${fmt1(r.stepsLast)}`).join(";")}>
      <h3 className="font-medium">{t("When the world changes", "当世界改变时")}</h3>
      <p className="text-sm">
        {t(
          "A maze with reward 1 at the goal (top right), γ = 0.95 and α = ε = 0.1. For 100 episodes the wall has one gap, on the left, and the shortest way is 16 steps. Then a second gap opens on the right (amber), and the shortest way becomes 10 steps. Both learners keep their tables and Dyna-Q keeps its model; they train for 300 more episodes.",
          "一个迷宫，目标在右上角，奖励为 1，γ = 0.95，α = ε = 0.1。前 100 个回合墙上只有左边一个缺口，最短路径为 16 步。然后右边又开了一个缺口（琥珀色），最短路径变为 10 步。两种学习者保留各自的表，Dyna-Q 还保留它的模型；再训练 300 个回合。",
        )}
      </p>
      <div className="flex flex-wrap gap-6">
        <MazeGrid m={after} path={dyna.path} gap={[3, 8]} label={t(`Dyna-Q with ${dyna.n} planning steps, after 300 more episodes: its greedy path is ${dyna.path.length - 1} steps`, `Dyna-Q（${dyna.n} 个规划步）再训练 300 个回合后：贪婪路径为 ${dyna.path.length - 1} 步`)} />
        {plus.length > 0 && reaches(plus.at(-1)!) && (
          <MazeGrid m={after} path={plus.at(-1)!.path} gap={[3, 8]} label={t(`Dyna-Q+ with ${plus.at(-1)!.n} planning steps: its greedy path is ${plus.at(-1)!.path.length - 1} steps`, `Dyna-Q+（${plus.at(-1)!.n} 个规划步）：贪婪路径为 ${plus.at(-1)!.path.length - 1} 步`)} />
        )}
      </div>
      <table className="w-full max-w-lg border border-line font-mono text-[11.5px]">
        <thead className="bg-surface text-muted">
          <tr>
            <th className="px-2 py-1 text-left font-normal">{t("learner", "学习者")}</th>
            <th className="px-2 py-1 text-right font-normal">{t("greedy path at the end", "最终贪婪路径")}</th>
            <th className="px-2 py-1 text-right font-normal">{t("steps per episode, last 50", "最后 50 回合每回合步数")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={`${r.n}${r.plus}`} className="border-t border-line">
              <td className="px-2 py-0.5">{name(r)}</td>
              <td className="px-2 py-0.5 text-right">{reaches(r) ? `${r.path.length - 1} ${t("steps", "步")}` : t("loops, chasing a bonus", "循环，在追逐奖励")}</td>
              <td className="px-2 py-0.5 text-right">{fmt1(r.stepsLast)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-sm text-muted">
        {t(
          "Neither Q-learning nor Dyna-Q takes the shortcut. The old route's values are positive and well rehearsed; the move north through the new gap is tried rarely if at all, so its value stays near 0, which looks worse, and ε = 0.1 rarely strings together the random moves needed to reach the gap and find out. Planning does not help: the model only holds moves that were tried, so replaying it rehearses the old route.",
          "Q-learning 和 Dyna-Q 都没有走捷径。旧路线的值为正且反复演练过；穿过新缺口向北的那一步很少甚至从未被尝试，值仍接近 0，看起来更差，而 ε = 0.1 很少能把到达缺口所需的随机动作连起来去发现它。规划也帮不上忙：模型里只有尝试过的动作，重放它只是在演练旧路线。",
        )}
      </p>
      {plus.length > 0 && (
        <p className="text-sm" data-dyna-plus>
          {t(
            `Dyna-Q+ adds a bonus κ√τ to the reward of each replayed move, where τ is the number of real steps since that move was last made (κ = ${DYNA_PLUS_KAPPA} here), and lets planning try moves never made from a visited cell. Moves left alone for long start to look attractive, so the agent goes back and tries them, and finds the gap: over the last 50 episodes it takes ${plus.map((r) => fmt1(r.stepsLast)).join(" and ")} steps per episode against ${fmt1(dyna.stepsLast)} for Dyna-Q. The price is that it keeps spending moves on checking, even when nothing has changed.`,
            `Dyna-Q+ 给每个被重放的动作的奖励加上 κ√τ，其中 τ 是自该动作上次真正执行以来的真实步数（这里 κ = ${DYNA_PLUS_KAPPA}），并允许规划尝试在访问过的格子里从未做过的动作。久未尝试的动作开始显得有吸引力，于是智能体回去尝试它们，从而发现了缺口：在最后 50 个回合中，它每回合走 ${plus.map((r) => fmt1(r.stepsLast)).join(" 和 ")} 步，而 Dyna-Q 为 ${fmt1(dyna.stepsLast)} 步。代价是即使什么都没变，它也会持续花动作去检查。`,
          )}
        </p>
      )}
      {kappas && (
        <figure className="space-y-1" data-dyna-kappa={kappas.map(({ kappa, row }) => `${kappa}:${reaches(row) ? row.path.length - 1 : "loop"}|${fmt1(row.stepsBefore)}|${fmt1(row.stepsLast)}`).join(";")}>
          <figcaption className="text-sm">{t("How big should the bonus be? Dyna-Q+ with 10 planning steps at three values of κ:", "奖励加成该多大？10 个规划步的 Dyna-Q+ 在三个 κ 值下：")}</figcaption>
          <table className="w-full max-w-xl border border-line font-mono text-[11.5px]">
            <thead className="bg-surface text-muted">
              <tr>
                <th className="px-2 py-1 text-left font-normal">κ</th>
                <th className="px-2 py-1 text-right font-normal">{t("steps per episode, before the change", "改变前每回合步数")}</th>
                <th className="px-2 py-1 text-right font-normal">{t("last 50", "最后 50 回合")}</th>
                <th className="px-2 py-1 text-right font-normal">{t("greedy path", "贪婪路径")}</th>
              </tr>
            </thead>
            <tbody>
              {kappas.map(({ kappa, row }) => (
                <tr key={kappa} className="border-t border-line">
                  <td className="px-2 py-0.5">{kappa}</td>
                  <td className="px-2 py-0.5 text-right">{fmt1(row.stepsBefore)}</td>
                  <td className="px-2 py-0.5 text-right">{fmt1(row.stepsLast)}</td>
                  <td className="px-2 py-0.5 text-right">{reaches(row) ? `${row.path.length - 1} ${t("steps", "步")}` : t("loops", "循环")}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-[12px] text-muted">
            {t(
              "Too small a bonus never pulls the agent back to the wall, so it misses the gap like Dyna-Q. Too large a bonus makes checking more attractive than reaching the goal: even before anything changes, episodes get several times longer. The useful range depends on the size of the rewards and on how long the agent goes between visits, so κ has to be tuned for the problem.",
              "加成太小，永远不能把智能体拉回墙边，于是它像 Dyna-Q 一样错过缺口。加成太大，检查就比到达目标更有吸引力：甚至在任何改变发生之前，回合就长了好几倍。有用的范围取决于奖励的大小和两次访问之间隔多久，所以 κ 要针对具体问题调整。",
            )}
          </p>
        </figure>
      )}
    </div>
  );
}

/** Prioritised sweeping against Dyna-Q: the same real experience, planning updates spent where values would change most. */
export function SweepingBlock() {
  const { t } = useT();
  const rows = useMemo(() => sweepingComparison(), []);
  const [revealed, setRevealed] = useState(false);
  const fewer = rows.every((r) => r.sweepUpdates < r.dynaUpdates);
  return (
    <div className="space-y-2 border-t border-line pt-3" data-dyna-sweep>
      <h3 className="font-medium">{t("Planning where it matters: prioritised sweeping", "在要紧处规划：优先扫描（prioritised sweeping）")}</h3>
      <p className="text-sm">
        {t(
          "Dyna-Q replays remembered moves at random, so most replays change nothing early on, when almost every value is still 0. Prioritised sweeping keeps a queue ordered by how much each move's value would change, |δ|, replays the top one, and then queues the moves that lead into the state it just changed, so a change spreads backwards along the route. It stops when no change is left above a small threshold. In the maze before the shortcut opens, 20 episodes, α = 0.5, ε = 0.1, seeds 1–10:",
          "Dyna-Q 随机重放记住的动作，所以在早期几乎所有值都还是 0 时，大多数重放什么也不改变。优先扫描维护一个按各动作的值会改变多少 |δ| 排序的队列，重放最前面的那个，然后把通向刚改变的状态的动作加入队列，使变化沿路线向后传播。当没有超过一个小阈值的变化时，它就停下。在捷径打开之前的迷宫中，20 个回合，α = 0.5，ε = 0.1，种子 1–10：",
        )}
      </p>
      <Predict
        question={{ en: "With the same planning budget per real step, which uses fewer planning updates over the 20 episodes?", zh: "在每个真实步骤的规划预算相同时，20 个回合中哪一个用的规划更新更少？" }}
        options={[
          { en: "Dyna-Q", zh: "Dyna-Q" },
          { en: "Prioritised sweeping", zh: "优先扫描" },
          { en: "About the same", zh: "差不多" },
        ]}
        answer={fewer ? 1 : 2}
        explanation={{
          en: `Prioritised sweeping: a median of ${rows.map((r) => `${r.sweepUpdates} against ${r.dynaUpdates} with ${r.n} planning steps`).join(", and ")}. It finds the shortest route on as many seeds (${rows.map((r) => `${r.sweepShortest} against ${r.dynaShortest} of 10 with ${r.n}`).join("; ")}), because it skips replays that would change nothing; Dyna-Q always spends its full budget.`,
          zh: `优先扫描：中位数为 ${rows.map((r) => `${r.sweepUpdates}，Dyna-Q 为 ${r.dynaUpdates}（${r.n} 个规划步）`).join("；")}。它找到最短路线的种子数一样多（${rows.map((r) => `${r.n} 个规划步时 10 个中 ${r.sweepShortest} 个对 ${r.dynaShortest} 个`).join("；")}），因为它跳过了不会改变任何值的重放；Dyna-Q 总是用完全部预算。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <SweepTable rows={rows} />}
    </div>
  );
}

export function SweepTable({ rows }: { rows: SweepRow[] }) {
  const { t } = useT();
  return (
    <table className="w-full max-w-xl border border-line font-mono text-[11.5px]" data-dyna-sweep-table={rows.map((r) => `${r.n}:${r.dynaShortest}|${r.dynaUpdates}|${r.sweepShortest}|${r.sweepUpdates}`).join(";")}>
      <thead className="bg-surface text-muted">
        <tr>
          <th className="px-2 py-1 text-left font-normal">{t("planning steps", "规划步数")}</th>
          <th className="px-2 py-1 text-right font-normal">{t("Dyna-Q: shortest / updates", "Dyna-Q：最短 / 更新数")}</th>
          <th className="px-2 py-1 text-right font-normal">{t("sweeping: shortest / updates", "优先扫描：最短 / 更新数")}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.n} className="border-t border-line">
            <td className="px-2 py-0.5">{r.n}</td>
            <td className="px-2 py-0.5 text-right">
              {r.dynaShortest}/10 · {r.dynaUpdates}
            </td>
            <td className="px-2 py-0.5 text-right">
              {r.sweepShortest}/10 · {r.sweepUpdates}
            </td>
          </tr>
        ))}
      </tbody>
      <caption className="caption-bottom pt-1 text-left font-sans text-[12px] text-muted">{t("Shortest: seeds whose greedy path is the 16-step route after 20 episodes. Updates: the median number of planning updates over those episodes.", "最短：20 个回合后贪婪路径是 16 步路线的种子数。更新数：这些回合中规划更新次数的中位数。")}</caption>
    </table>
  );
}

/** When the known route closes: the agent runs into the change, so its model is corrected and planning spreads the news. */
export function BlockingView({ after, rows }: { after: GridMDP; rows: BlockingResult[] }) {
  const { t } = useT();
  const q = rows.find((r) => r.n === 0)!;
  const best = rows.filter((r) => r.n > 0).reduce((a, b) => (b.stepsAfter < a.stepsAfter ? b : a));
  return (
    <div className="space-y-2 border-t border-line pt-3" data-dyna-blocking={rows.map((r) => `${r.n}:${r.path.length - 1}|${fmt1(r.stepsAfter)}|${fmt1(r.stepsLast)}`).join(";")}>
      <h3 className="font-medium">{t("When the known route closes", "当已知路线被堵住时")}</h3>
      <p className="text-sm">
        {t(
          "The opposite change: for 100 episodes the gap is on the right and the shortest way is 10 steps; then it closes and a gap opens on the left, so the shortest way becomes 16 steps. Same rewards and settings, at most 5,000 steps per episode.",
          "相反的改变：前 100 个回合缺口在右边，最短路径为 10 步；随后它被堵住，左边开了一个缺口，最短路径变为 16 步。奖励和设置相同，每回合最多 5,000 步。",
        )}
      </p>
      <MazeGrid m={after} path={best.path} gap={[3, 0]} label={t(`Dyna-Q with ${best.n} planning steps, after 300 more episodes: its greedy path is ${best.path.length - 1} steps`, `Dyna-Q（${best.n} 个规划步）再训练 300 个回合后：贪婪路径为 ${best.path.length - 1} 步`)} />
      <table className="w-full max-w-xl border border-line font-mono text-[11.5px]">
        <thead className="bg-surface text-muted">
          <tr>
            <th className="px-2 py-1 text-left font-normal">{t("planning steps", "规划步数")}</th>
            <th className="px-2 py-1 text-right font-normal">{t("steps per episode, 10 after the change", "改变后 10 个回合每回合步数")}</th>
            <th className="px-2 py-1 text-right font-normal">{t("last 50", "最后 50 回合")}</th>
            <th className="px-2 py-1 text-right font-normal">{t("greedy path", "贪婪路径")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.n} className="border-t border-line">
              <td className="px-2 py-0.5">{r.n === 0 ? t("0 (Q-learning)", "0（Q-learning）") : r.n}</td>
              <td className="px-2 py-0.5 text-right">{fmt1(r.stepsAfter)}</td>
              <td className="px-2 py-0.5 text-right">{fmt1(r.stepsLast)}</td>
              <td className="px-2 py-0.5 text-right">
                {r.path.length - 1} {t("steps", "步")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-sm text-muted">
        {t(
          `This time Dyna-Q adapts. The change is on the route it follows, so it bumps into the new wall at once, its model records that the move now goes nowhere, and planning pushes the lower value back along the old route. Right after the change, Q-learning spends ${fmt1(q.stepsAfter)} steps per episode, ${q.stepsAfter >= 5000 ? "the cap, " : ""}against ${fmt1(best.stepsAfter)} for Dyna-Q with ${best.n} planning steps. Changes that make the world worse on the known route are found by acting; changes that make it better somewhere else are not.`,
          `这次 Dyna-Q 适应了。改变就在它走的路线上，所以它立刻撞上新墙，模型记录下这一步现在原地不动，规划把更低的值沿旧路线向后推。改变刚发生后，Q-learning 每回合走 ${fmt1(q.stepsAfter)} 步${q.stepsAfter >= 5000 ? "（上限）" : ""}，而 ${best.n} 个规划步的 Dyna-Q 为 ${fmt1(best.stepsAfter)} 步。让已知路线变差的改变会在行动中被发现；让别处变好的改变则不会。`,
        )}
      </p>
    </div>
  );
}

const f3 = (x: number) => x.toFixed(3);
const CELL_MOVE: Record<string, [string, string]> = { N: ["north", "北"], E: ["east", "东"], S: ["south", "南"], W: ["west", "西"] };

/** What the model remembers in a slippery world: the last outcome of each move, or how often each outcome happened. */
export function SlipperyBlock() {
  const { t } = useT();
  const { truth, rows } = useMemo(() => slipperyModels(), []);
  const [revealed, setRevealed] = useState(false);
  const err = (k: "q" | "last" | "counted") => rows.filter((r) => Math.abs(r[k] - truth) < 0.02).length;
  const scores = [err("q"), err("last"), err("counted")];
  return (
    <div className="space-y-2 border-t border-line pt-3" data-dyna-slippery>
      <h3 className="font-medium">{t("What the model should remember in a slippery world", "在打滑的世界里，模型应该记住什么")}</h3>
      <p className="text-sm">
        {t(
          `The Markov Decision Process Lab's stochastic preset: each move goes the intended way 60% of the time and slips sideways otherwise. Value iteration gives the start state's true value, ${f3(truth)}. Dyna-Q's model so far remembered only the last outcome of each move. A counted model instead records how often each outcome happened, and planning uses the expected update over them: the target averages r + γ max Q(s′, ·) over the outcomes, weighted by their counts. 300 episodes, α = ε = 0.1, 20 planning steps, seeds 1–5.`,
          `马尔可夫决策过程实验室的随机预设：每次移动 60% 的概率按预期方向走，否则向侧面打滑。值迭代给出起点的真实值 ${f3(truth)}。到目前为止，Dyna-Q 的模型只记住每个动作最后一次的结果。计数模型（counted model）则记录每种结果出现的次数，规划使用对它们的期望更新（expected update）：目标是按次数加权、对各结果的 r + γ max Q(s′, ·) 取平均。300 个回合，α = ε = 0.1，20 个规划步，种子 1–5。`,
        )}
      </p>
      <Predict
        question={{ en: "Which estimate lands within 0.02 of the true value on the most seeds?", zh: "哪种估计在最多的种子上与真实值相差不到 0.02？" }}
        options={[
          { en: "Q-learning, no model", zh: "Q-learning，没有模型" },
          { en: "Dyna-Q, last outcome", zh: "Dyna-Q，最后一次结果" },
          { en: "Dyna-Q, counted model", zh: "Dyna-Q，计数模型" },
        ]}
        answer={scores.indexOf(Math.max(...scores))}
        explanation={{
          en: `The counted model: ${scores[2]} of 5 seeds, against ${scores[0]} for Q-learning and ${scores[1]} for the last-outcome model, which is too high on every seed. Planning with expected updates averages away the slips instead of replaying whichever happened last, and it does so many times per real step, so the values settle where Q-learning's single noisy samples keep wandering.`,
          zh: `计数模型：5 个种子中有 ${scores[2]} 个，Q-learning 为 ${scores[0]} 个，最后一次结果模型为 ${scores[1]} 个，后者在每个种子上都偏高。用期望更新规划会把打滑平均掉，而不是重放最后发生的那一次；每个真实步骤它都这样做很多次，所以值能稳定下来，而 Q-learning 单个带噪声的样本会让值一直游移。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <SlipperyTable truth={truth} rows={rows} />}
    </div>
  );
}

export function SlipperyTable({ truth, rows }: { truth: number; rows: SlipperyRow[] }) {
  const { t } = useT();
  const off = rows.filter((r) => Math.abs(r.counted - truth) >= 0.05);
  return (
    <div className="space-y-2">
      <table className="w-full max-w-xl border border-line font-mono text-[11.5px]" data-dyna-slippery-table={rows.map((r) => `${r.seed}:${f3(r.q)}|${f3(r.last)}|${f3(r.counted)}`).join(";")}>
        <thead className="bg-surface text-muted">
          <tr>
            <th className="px-2 py-1 text-left font-normal">{t("seed", "种子")}</th>
            <th className="px-2 py-1 text-right font-normal">{t("Q-learning", "Q-learning")}</th>
            <th className="px-2 py-1 text-right font-normal">{t("last outcome", "最后一次结果")}</th>
            <th className="px-2 py-1 text-right font-normal">{t("counted", "计数模型")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.seed} className="border-t border-line">
              <td className="px-2 py-0.5">{r.seed}</td>
              {[r.q, r.last, r.counted].map((v, k) => (
                <td key={k} className={`px-2 py-0.5 text-right ${Math.abs(v - truth) < 0.02 ? "text-accent" : ""}`}>
                  {f3(v)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        <caption className="caption-bottom pt-1 text-left font-sans text-[12px] text-muted">{t(`The start state's estimated value; the true value is ${f3(truth)}. Values within 0.02 of it are in the accent colour.`, `起点的估计值；真实值为 ${f3(truth)}。与之相差不到 0.02 的值用强调色标出。`)}</caption>
      </table>
      {off.map((r) => (
        <p key={r.seed} className="text-sm text-muted" data-dyna-slippery-off={r.seed}>
          {t(
            `On seed ${r.seed} the counted model is ${f3(r.counted)}, well below the truth. Its model is accurate for the moves it tried, but some moves were never tried (${r.untried.map((u) => { const [rc, a] = u.split(":"); const [y, x] = rc.split(",").map(Number); return `${CELL_MOVE[a][0]} from row ${y + 1}, column ${x + 1}`; }).join("; ")}), so their values are still 0 and the route through them looks worthless. Counting averages away the noise only for moves tried often enough, and it cannot fill in moves the agent never made.`,
            `在种子 ${r.seed} 上，计数模型为 ${f3(r.counted)}，远低于真实值。它对尝试过的动作的模型是准确的，但有些动作从未被尝试（${r.untried.map((u) => { const [rc, a] = u.split(":"); const [y, x] = rc.split(",").map(Number); return `第 ${y + 1} 行第 ${x + 1} 列向${CELL_MOVE[a][1]}`; }).join("；")}），它们的值仍为 0，经过它们的路线看起来毫无价值。计数只能为被尝试足够多次的动作平均掉噪声，也无法补上智能体从未做过的动作。`,
          )}
        </p>
      ))}
    </div>
  );
}
