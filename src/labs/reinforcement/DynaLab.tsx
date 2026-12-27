"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { cliffDyna, shortcutExperiment, type ShortcutResult } from "@/lib/algorithms/rl";
import type { GridMDP } from "@/lib/algorithms/mdp";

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
  const { after, rows } = useMemo(() => shortcutExperiment(1), []);
  return <ShortcutView after={after} rows={rows} />;
}

export function ShortcutView({ after, rows }: { after: GridMDP; rows: ShortcutResult[] }) {
  const { t } = useT();
  const dyna = rows.at(-1)!;
  return (
    <div className="space-y-2 border-t border-line pt-3" data-dyna-shortcut={rows.map((r) => `${r.n}:${r.path.length - 1}|${fmt1(r.stepsLast)}`).join(";")}>
      <h3 className="font-medium">{t("When the world changes", "当世界改变时")}</h3>
      <p className="text-sm">
        {t(
          "A maze with reward 1 at the goal (top right), γ = 0.95 and α = ε = 0.1. For 100 episodes the wall has one gap, on the left, and the shortest way is 16 steps. Then a second gap opens on the right (amber), and the shortest way becomes 10 steps. Both learners keep their tables and Dyna-Q keeps its model; they train for 300 more episodes.",
          "一个迷宫，目标在右上角，奖励为 1，γ = 0.95，α = ε = 0.1。前 100 个回合墙上只有左边一个缺口，最短路径为 16 步。然后右边又开了一个缺口（琥珀色），最短路径变为 10 步。两种学习者保留各自的表，Dyna-Q 还保留它的模型；再训练 300 个回合。",
        )}
      </p>
      <MazeGrid m={after} path={dyna.path} gap={[3, 8]} label={t(`Dyna-Q with ${dyna.n} planning steps, after 300 more episodes: its greedy path is ${dyna.path.length - 1} steps`, `Dyna-Q（${dyna.n} 个规划步）再训练 300 个回合后：贪婪路径为 ${dyna.path.length - 1} 步`)} />
      <table className="w-full max-w-lg border border-line font-mono text-[11.5px]">
        <thead className="bg-surface text-muted">
          <tr>
            <th className="px-2 py-1 text-left font-normal">{t("planning steps", "规划步数")}</th>
            <th className="px-2 py-1 text-right font-normal">{t("greedy path at the end", "最终贪婪路径")}</th>
            <th className="px-2 py-1 text-right font-normal">{t("steps per episode, last 50", "最后 50 回合每回合步数")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.n} className="border-t border-line">
              <td className="px-2 py-0.5">{r.n === 0 ? t("0 (Q-learning)", "0（Q-learning）") : r.n}</td>
              <td className="px-2 py-0.5 text-right">
                {r.path.length - 1} {t("steps", "步")}
              </td>
              <td className="px-2 py-0.5 text-right">{fmt1(r.stepsLast)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-sm text-muted">
        {t(
          "None of them takes the shortcut. The old route's values are positive and well rehearsed; the move north through the new gap is tried rarely if at all, so its value stays near 0, which looks worse, and ε = 0.1 rarely strings together the random moves needed to reach the gap and find out. Planning does not help: the model only holds moves that were tried, so replaying it rehearses the old route. Dyna-Q+, which adds a bonus for moves not tried in a long time, was proposed for this situation.",
          "它们都没有走捷径。旧路线的值为正且反复演练过；穿过新缺口向北的那一步很少甚至从未被尝试，值仍接近 0，看起来更差，而 ε = 0.1 很少能把到达缺口所需的随机动作连起来去发现它。规划也帮不上忙：模型里只有尝试过的动作，重放它只是在演练旧路线。Dyna-Q+ 为很久没尝试的动作加上奖励，正是为这种情况提出的。",
        )}
      </p>
    </div>
  );
}
