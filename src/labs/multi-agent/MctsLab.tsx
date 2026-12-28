"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { CHART_KEYS, tooltipStyle } from "@/components/visualization/chartTooltip";
import { MCTS_BUDGETS, MCTS_POSITIONS, MCTS_SEEDS, moveValues, optimalMoves, toMove, uct, UCT_C, type MctsPosition } from "@/lib/algorithms/mcts";

/** Seeds (of MCTS_SEEDS) on which UCT picks a minimax-optimal move, per budget in MCTS_BUDGETS; recomputed by a unit test. */
export const MCTS_RECORDED: Record<MctsPosition, number[]> = {
  hiddenWin: [0, 3, 7, 6, 25, 30],
  onlyDraw: [8, 5, 13, 27, 30, 30],
  centreDraw: [11, 18, 16, 27, 30, 30],
};

const POSITION_KEYS = Object.keys(MCTS_POSITIONS) as MctsPosition[];
const f2 = (x: number) => x.toFixed(2);
const pct = (k: number) => `${Math.round((100 * k) / MCTS_SEEDS)}%`;

/** Monte Carlo tree search with UCT on tic-tac-toe positions whose exact values are known. */
export function MctsLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const at300 = MCTS_RECORDED.hiddenWin[MCTS_BUDGETS.indexOf(300)];
  const at3000 = MCTS_RECORDED.hiddenWin[MCTS_BUDGETS.indexOf(3000)];
  return (
    <div className="space-y-3" data-mcts-lab>
      <h3 className="font-medium">{t("Monte Carlo tree search: estimating values by random play", "蒙特卡洛树搜索（Monte Carlo tree search）：用随机对局估计价值")}</h3>
      <p className="text-sm">
        {t(
          "Minimax needs the whole game tree, or a depth limit and an evaluation function. Monte Carlo tree search (MCTS) needs neither: it grows a tree one node per iteration and estimates each node's value from games finished by random moves (playouts). Each iteration selects a path from the root with the UCB1 rule, expands one new child, plays randomly to the end, and backs the result up the path (1 for a win, ½ for a draw, 0 for a loss, each node scored for the player who moved into it). The move it finally plays is the most visited child of the root. UCB1 balances a child's mean reward against how rarely it has been tried:",
          "极小极大需要整棵博弈树，或者深度限制加评估函数。蒙特卡洛树搜索（MCTS）两者都不需要：它每次迭代给树添加一个节点，并用随机走完的对局（playout，模拟对局）估计每个节点的价值。每次迭代用 UCB1 规则从根选出一条路径，扩展一个新子节点，随机走到终局，再把结果沿路径回传（赢 1、平 ½、输 0，每个节点按走进它的一方计分）。最终下的着法是根节点访问次数最多的子节点。UCB1 在子节点的平均回报与它被尝试的稀少程度之间取得平衡：",
        )}
      </p>
      <p className="font-mono text-sm">UCB1 = w/n + c·√(ln N / n)</p>
      <p className="text-sm">
        {t(
          `Here w/n is the child's mean reward over its n visits, N is the parent's visits and c = √2 ≈ ${UCT_C.toFixed(3)}. The positions below come from tic-tac-toe, small enough that exact minimax values are known for every move, so each choice can be checked.`,
          `其中 w/n 是子节点 n 次访问的平均回报，N 是父节点的访问次数，c = √2 ≈ ${UCT_C.toFixed(3)}。下面的局面来自井字棋（tic-tac-toe），规模小到每个着法的精确极小极大值都已知，所以每次选择都能核对。`,
        )}
      </p>
      <MctsExplorer />
      <Predict
        question={{
          en: `The hidden-win position (X to move; only one move wins). Over ${MCTS_SEEDS} seeds, with 300 playouts each, how often does UCT play the winning move?`,
          zh: `“隐藏的必胜着”局面（轮到 X；只有一个着法必胜）。在 ${MCTS_SEEDS} 个种子上、每次 300 次模拟对局，UCT 多常下出必胜着？`,
        }}
        options={[
          { en: "Almost always (90% or more)", zh: "几乎总是（90% 或以上）" },
          { en: "About half the time", zh: "约一半的时候" },
          { en: "Rarely (under 25%)", zh: "很少（不到 25%）" },
        ]}
        answer={at300 >= 0.9 * MCTS_SEEDS ? 0 : at300 >= 0.35 * MCTS_SEEDS && at300 <= 0.65 * MCTS_SEEDS ? 1 : at300 < 0.25 * MCTS_SEEDS ? 2 : 1}
        explanation={{
          en: `${at300} of ${MCTS_SEEDS} (${pct(at300)}). The winning move only wins against a defender who replies well; random playouts assume a random opponent, under whom the centre and other moves look as good or better. The estimates become minimax values only where the tree is deep enough for the selection rule, not the random playouts, to choose the replies. With 3,000 playouts that happens: ${at3000} of ${MCTS_SEEDS}.`,
          zh: `${MCTS_SEEDS} 个中有 ${at300} 个（${pct(at300)}）。必胜着只有在防守方好好应对时才显出必胜；随机模拟对局假设对手随机走，在这种对手面前中心等着法看起来一样好甚至更好。只有当树足够深、由选择规则而不是随机模拟来选择应着时，估计值才会变成极小极大值。3,000 次模拟对局时做到了：${MCTS_SEEDS} 个中有 ${at3000} 个。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <MctsChart />}
    </div>
  );
}

const valueName = (v: number, t: (en: string, zh: string) => string) => (v > 0 ? t("win", "胜") : v < 0 ? t("loss", "负") : t("draw", "平"));

/** One UCT run: the board with visit counts, the root's children and the first iterations. */
export function MctsExplorer({ initial = "hiddenWin" }: { initial?: MctsPosition }) {
  const { t } = useT();
  const [pos, setPos] = useState<MctsPosition>(initial);
  const [playouts, setPlayouts] = useState(100);
  const [seed, setSeed] = useState(1);
  const board = MCTS_POSITIONS[pos];
  const run = useMemo(() => uct(board, playouts, seed, { traceLimit: 6 }), [board, playouts, seed]);
  const values = useMemo(() => new Map(moveValues(board).map((m) => [m.move, m.value])), [board]);
  const best = optimalMoves(board);
  const ok = best.includes(run.chosen);
  const player = toMove(board);
  const total = run.children.reduce((a, c) => a + c.visits, 0);
  const visits = new Map(run.children.map((c) => [c.move, c.visits]));
  const names: Record<MctsPosition, string> = {
    hiddenWin: t("hidden win (X to move)", "隐藏的必胜着（轮到 X）"),
    onlyDraw: t("only one move draws (O to move)", "只有一个着法能平（轮到 O）"),
    centreDraw: t("take the centre or lose (O to move)", "不占中心就输（轮到 O）"),
  };
  return (
    <div className="space-y-2 border border-line p-3" data-mcts={`${pos}|${playouts}|${seed}|${run.chosen}|${ok ? "optimal" : "not"}|${run.treeSize}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("position", "局面")}</span>
          <select className={selectClass} value={pos} onChange={(e) => setPos(e.target.value as MctsPosition)}>
            {POSITION_KEYS.map((k) => (
              <option key={k} value={k}>
                {names[k]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("playouts", "模拟对局数")}</span>
          <select className={selectClass} value={playouts} onChange={(e) => setPlayouts(Number(e.target.value))}>
            {MCTS_BUDGETS.map((n) => (
              <option key={n} value={n}>
                {n.toLocaleString("en-US")}
              </option>
            ))}
          </select>
        </label>
        <div className="w-40">
          <Slider label={t("seed", "种子")} value={seed} min={1} max={MCTS_SEEDS} onChange={setSeed} />
        </div>
      </div>
      <div className="flex flex-wrap items-start gap-4">
        <div className="grid shrink-0 grid-cols-3 gap-0.5 bg-line p-0.5" role="img" aria-label={t("Board with the share of root visits on each empty cell", "棋盘，每个空格上标出根节点访问次数的占比")}>
          {[...board].map((c, i) => {
            const share = total ? (visits.get(i) ?? 0) / total : 0;
            return (
              <div key={i} className={`relative flex h-14 w-14 flex-col items-center justify-center bg-surface font-mono ${i === run.chosen ? "outline outline-2 -outline-offset-2 outline-[var(--accent)]" : ""}`} style={c === "." ? { backgroundColor: `color-mix(in srgb, var(--accent) ${Math.round(share * 70)}%, var(--surface))` } : undefined}>
                <span className="absolute left-0.5 top-0 text-[9px] text-muted">{i}</span>
                {c === "." ? <span className="text-[11px]">{Math.round(share * 100)}%</span> : <span className="font-sans text-xl font-medium">{c}</span>}
              </div>
            );
          })}
        </div>
        <div className="min-w-0 flex-1 overflow-x-auto">
          <table className="min-w-max font-mono text-xs">
            <thead>
              <tr className="text-left text-muted">
                <th className="pr-3 font-normal">{t("cell", "格")}</th>
                <th className="pr-3 font-normal">{t("visits", "访问")}</th>
                <th className="pr-3 font-normal">{t("mean", "平均")}</th>
                <th className="pr-3 font-normal">UCB1</th>
                <th className="pr-3 font-normal">{t("minimax", "极小极大")}</th>
              </tr>
            </thead>
            <tbody>
              {run.children.map((ch) => (
                <tr key={ch.move} className={`border-t border-line ${ch.move === run.chosen ? "text-accent" : ""}`}>
                  <td className="pr-3">{ch.move}</td>
                  <td className="pr-3">{ch.visits}</td>
                  <td className="pr-3">{f2(ch.mean)}</td>
                  <td className="pr-3">{f2(ch.ucb)}</td>
                  <td className="pr-3">{valueName(values.get(ch.move)!, t)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-sm">
        {t(
          `${player} to move. After ${playouts.toLocaleString("en-US")} playouts the tree has ${run.treeSize.toLocaleString("en-US")} nodes and reaches ${run.depth} moves deep. UCT plays cell ${run.chosen}, the most visited, which is ${ok ? "a minimax-optimal move" : `not optimal: with perfect play it ${values.get(run.chosen)! < 0 ? "loses" : "only draws"}, while cell ${best.join(" or ")} ${values.get(best[0])! > 0 ? "wins" : "draws"}`}.`,
          `轮到 ${player}。${playouts.toLocaleString("en-US")} 次模拟对局后，树有 ${run.treeSize.toLocaleString("en-US")} 个节点，深达 ${run.depth} 步。UCT 下在访问最多的第 ${run.chosen} 格，${ok ? "这是极小极大最优的着法" : `这不是最优着：双方完美对弈时它${values.get(run.chosen)! < 0 ? "会输" : "只能平"}，而第 ${best.join(" 或 ")} 格${values.get(best[0])! > 0 ? "能赢" : "能平"}`}。`,
        )}
      </p>
      <div className="space-y-0.5 font-mono text-xs">
        <p className="text-muted">{t(`first iterations: path chosen (cells), then the playout's reward for ${player}`, `前几次迭代：选出的路径（格号），以及模拟对局给 ${player} 的回报`)}</p>
        <ol className="list-inside list-decimal">
          {run.iterations.map((it, k) => (
            <li key={k}>
              {it.path.join(" → ")} : {it.reward}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/** How often UCT picks a minimax-optimal move against the playout budget, one line per position. */
export function MctsChart() {
  const { t } = useT();
  const data = MCTS_BUDGETS.map((n, i) => ({ n, hiddenWin: Math.round((100 * MCTS_RECORDED.hiddenWin[i]) / MCTS_SEEDS), onlyDraw: Math.round((100 * MCTS_RECORDED.onlyDraw[i]) / MCTS_SEEDS), centreDraw: Math.round((100 * MCTS_RECORDED.centreDraw[i]) / MCTS_SEEDS) }));
  return (
    <figure className="space-y-1" data-mcts-chart={POSITION_KEYS.map((k) => MCTS_RECORDED[k].join(",")).join("|")}>
      <figcaption className="font-mono text-[11px] text-muted">{t(`share of ${MCTS_SEEDS} seeds on which UCT plays a minimax-optimal move`, `${MCTS_SEEDS} 个种子中 UCT 下出极小极大最优着的比例`)}</figcaption>
      <div className="h-56 border border-line bg-surface/50 p-2">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 14, left: 0 }} title={t("Optimal moves against playouts", "最优着比例与模拟对局数")} desc={t(`For each budget from 10 to 3,000 playouts, the percentage of ${MCTS_SEEDS} seeds on which UCT's most visited move is minimax-optimal, in three tic-tac-toe positions; the budget axis is logarithmic.` + CHART_KEYS.en, `对 10 到 3,000 次模拟对局的每个预算，三个井字棋局面中 UCT 访问最多的着法为极小极大最优的种子比例（共 ${MCTS_SEEDS} 个种子）；预算轴为对数刻度。` + CHART_KEYS.zh)}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" />
            <XAxis dataKey="n" type="number" scale="log" domain={[10, 3000]} ticks={MCTS_BUDGETS} stroke="var(--muted)" fontSize={11} label={{ value: t("playouts", "模拟对局数"), position: "insideBottom", offset: -8, fill: "var(--muted)", fontSize: 11 }} />
            <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} unit="%" stroke="var(--muted)" fontSize={11} />
            <Tooltip {...tooltipStyle} />
            <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} itemSorter={null} />
            <Line type="linear" dataKey="hiddenWin" name={t("hidden win", "隐藏的必胜着")} stroke="var(--series-1)" strokeWidth={2} dot={{ r: 3 }} />
            <Line type="linear" dataKey="onlyDraw" name={t("only one draw", "唯一平局着")} stroke="var(--series-2)" strokeWidth={2} dot={{ r: 3 }} />
            <Line type="linear" dataKey="centreDraw" name={t("centre or lose", "不占中心就输")} stroke="var(--series-3)" strokeWidth={2} dot={{ r: 3 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="text-sm">
        {t(
          "Every line reaches 100%, as theory says it should: with enough iterations UCT's choices at the root converge to the minimax move in a finite game. How many iterations that takes depends on how far the random-play estimate is from the minimax value. Where a move is only good against a careful opponent (the hidden win), the curve stays low until the tree itself covers the critical replies; where the bad moves already lose often in random play, few playouts suffice. MCTS shines in games too large to search fully, where it needs no evaluation function; the price is that its early estimates measure play against a random opponent, not a good one.",
          "每条线都到达 100%，与理论一致：在有限博弈中，迭代足够多时 UCT 在根节点的选择收敛到极小极大着法。需要多少次迭代取决于随机对局估计与极小极大值相差多远。若某个着法只在对手谨慎时才好（隐藏的必胜着），曲线一直很低，直到树本身覆盖了关键应着；若坏着法在随机对局中已经常输，少量模拟对局就够了。MCTS 擅长无法完整搜索的大型博弈，它不需要评估函数；代价是早期估计衡量的是对随机对手的表现，而不是对好对手的表现。",
        )}
      </p>
    </figure>
  );
}
