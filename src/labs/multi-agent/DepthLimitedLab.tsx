"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { DL_DEPTHS, DL_POSITIONS, DL_RANDOM_GAMES, dlChoose, openLines, WIN, type DlPosition } from "@/lib/algorithms/depthLimited";
import { moveValues, optimalMoves, toMove } from "@/lib/algorithms/mcts";

type Result = "X" | "O" | "draw";
/** dlTable() over all 4,520 reachable unfinished positions; recomputed by a unit test.
 *  [depth, optimal choices, mean positions evaluated per decision (1 d.p.), vs perfect as X, vs perfect as O, vs random O as X (W/D/L), vs random X as O (W/D/L)] */
export const DL_RECORDED: [number, number, number, Result, Result, string, string][] = [
  [1, 3986, 2.9, "draw", "draw", "98/2/0", "74/10/16"],
  [2, 4297, 7.7, "draw", "draw", "98/2/0", "90/8/2"],
  [3, 4420, 17.2, "draw", "draw", "100/0/0", "94/4/2"],
  [4, 4483, 32.8, "draw", "X", "100/0/0", "77/10/13"],
  [5, 4506, 50.3, "draw", "X", "100/0/0", "79/7/14"],
  [6, 4520, 61.4, "draw", "draw", "99/1/0", "91/9/0"],
  [7, 4520, 50.5, "draw", "draw", "99/1/0", "83/17/0"],
  [8, 4520, 28.3, "draw", "draw", "100/0/0", "83/17/0"],
  [9, 4520, 0, "draw", "draw", "100/0/0", "83/17/0"],
];
export const DL_POSITION_COUNT = 4520;

const POSITION_KEYS = Object.keys(DL_POSITIONS) as DlPosition[];

/** Depth-limited minimax with the open-lines evaluation function on tic-tac-toe. */
export function DepthLimitedLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const losing = DL_RECORDED.filter((r) => r[4] === "X").map((r) => r[0]);
  return (
    <div className="space-y-3" data-dl-lab>
      <h3 className="font-medium">{t("Depth-limited minimax with an evaluation function", "带评估函数的深度受限极小极大（depth-limited minimax）")}</h3>
      <p className="text-sm">
        {t(
          "Full minimax searches to the end of the game. In a larger game that is impossible, so the search stops after d plies (moves by either player) and scores the positions it reaches with an evaluation function: a fast guess at how good a position is. Below d plies the values are backed up exactly as in minimax, max for X and min for O. A finished game still gets its true value, so a forced win inside the horizon is always seen. The classic evaluation for tic-tac-toe counts open lines:",
          "完整的极小极大一直搜索到终局。在更大的博弈中这不可能，所以搜索在 d 层（ply，任一方走一步）之后停止，并用评估函数（evaluation function）给到达的局面打分：对局面好坏的快速猜测。在 d 层以内，价值的回传与极小极大完全相同，X 取最大，O 取最小。已结束的对局仍然得到真实价值，所以视野（horizon）以内的强制获胜总能被看到。井字棋的经典评估函数数的是开放线（open lines）：",
        )}
      </p>
      <p className="font-mono text-sm">{t("eval(b) = (lines with no O) − (lines with no X)", "eval(b) = （不含 O 的线数）−（不含 X 的线数）")}</p>
      <p className="text-sm">
        {t(
          `Of the 8 lines (3 rows, 3 columns, 2 diagonals), a line with no O is still open to X, and a line with no X is still open to O. A win for X scores +${WIN} and a win for O −${WIN}, more than any open-lines score, so a forced result always beats a guess. When several moves tie, the lowest-numbered cell is played. Every choice below is checked against exact minimax.`,
          `8 条线（3 行、3 列、2 条对角线）中，没有 O 的线对 X 仍然开放，没有 X 的线对 O 仍然开放。X 获胜记 +${WIN}，O 获胜记 −${WIN}，超过任何开放线得分，所以确定的结果总是胜过猜测。几个着法同分时，下编号最小的格。下面每个选择都与精确的极小极大核对。`,
        )}
      </p>
      <DlExplorer />
      <Predict
        question={{
          en: `The depth-limited player plays O against a perfect X, for every depth limit from 1 to 9. Which depths lose?`,
          zh: `深度受限的一方执 O，对阵完美的 X，深度限制取 1 到 9 的每一个。哪些深度会输？`,
        }}
        options={[
          { en: "None: tic-tac-toe is a draw and every depth finds it", zh: "都不会：井字棋是平局，每个深度都能找到" },
          { en: "The shallow ones (1 and 2); deeper search never does worse", zh: "浅的（1 和 2）；更深的搜索从不更差" },
          { en: "Some deeper limits lose while shallower ones draw", zh: "一些更深的限制会输，而更浅的能平" },
        ]}
        answer={losing.length && losing[0] > 1 ? 2 : losing.length ? 1 : 0}
        explanation={{
          en: `Depths ${losing.join(" and ")} lose; 1, 2, 3 and 6 to 9 draw. A perfect X opens in the corner (cell 0). Depth 4 scores the other corner of the top row (cell 2) and the centre the same, −2, and the tie goes to cell 2; depth 5 scores the edge (cell 1) and the centre the same, 0, and plays cell 1. Both replies lose to correct play, which neither horizon reaches. Depths 1 to 3 rate the centre best, for reasons that have nothing to do with the loss they cannot see either; depth 6 sees that every reply but the centre loses. A deeper search is not guaranteed to choose better when the evaluation is a guess.`,
          zh: `深度 ${losing.join(" 和 ")} 会输；1、2、3 以及 6 到 9 能平。完美的 X 先下角（第 0 格）。深度 4 给同一行的另一个角（第 2 格）和中心相同的分数 −2，平分时下第 2 格；深度 5 给边（第 1 格）和中心相同的分数 0，下第 1 格。这两个应着在正确应对下都会输，而两个视野都看不到。深度 1 到 3 认为中心最好，理由与它们同样看不到的输局无关；深度 6 看出除了中心之外每个应着都会输。当评估只是猜测时，更深的搜索并不保证选得更好。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <DlTable />}
    </div>
  );
}

const resultName = (v: number, t: (en: string, zh: string) => string) => (v > 0 ? t("win", "胜") : v < 0 ? t("loss", "负") : t("draw", "平"));

/** One depth-limited decision: each move's backed-up value, the choice, and how it compares with exact minimax. */
export function DlExplorer({ initial = "corner" }: { initial?: DlPosition }) {
  const { t } = useT();
  const [pos, setPos] = useState<DlPosition>(initial);
  const [depth, setDepth] = useState(2);
  const board = DL_POSITIONS[pos];
  const choice = useMemo(() => dlChoose(board, depth), [board, depth]);
  const exact = useMemo(() => new Map(moveValues(board).map((m) => [m.move, m.value])), [board]);
  const best = optimalMoves(board);
  const ok = best.includes(choice.move);
  const player = toMove(board);
  const top = Math.max(...choice.values.map((v) => v.value));
  const tied = choice.values.filter((v) => v.value === top).map((v) => v.move);
  const lines = openLines(board);
  const value = new Map(choice.values.map((v) => [v.move, v.value]));
  const names: Record<DlPosition, string> = {
    corner: t("X took a corner (O to move)", "X 占了角（轮到 O）"),
    fork: t("X holds two corners (O to move)", "X 占了两个对角（轮到 O）"),
    block: t("X threatens a row (O to move)", "X 威胁一行（轮到 O）"),
    empty: t("empty board (X to move)", "空棋盘（轮到 X）"),
  };
  const show = (v: number) => (Math.abs(v) === WIN ? (v > 0 ? "+∞" : "−∞") : v > 0 ? `+${v}` : v < 0 ? `−${-v}` : "0");
  return (
    <div className="space-y-2 border border-line p-3" data-dl={`${pos}|${depth}|${choice.move}|${ok ? "optimal" : "not"}|${tied.join(",")}|${choice.evaluated}|${choice.nodes}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("position", "局面")}</span>
          <select className={selectClass} value={pos} onChange={(e) => setPos(e.target.value as DlPosition)}>
            {POSITION_KEYS.map((k) => (
              <option key={k} value={k}>
                {names[k]}
              </option>
            ))}
          </select>
        </label>
        <div className="w-44">
          <Slider label={t("depth limit (plies)", "深度限制（层）")} value={depth} min={1} max={9} onChange={setDepth} />
        </div>
      </div>
      <div className="flex flex-wrap items-start gap-4">
        <div className="grid shrink-0 grid-cols-3 gap-0.5 bg-line p-0.5" role="img" aria-label={t(`Board with each empty cell's backed-up value at depth ${depth}`, `棋盘，每个空格标出深度 ${depth} 时回传的价值`)}>
          {[...board].map((c, i) => (
            <div key={i} className={`relative flex h-14 w-14 flex-col items-center justify-center bg-surface font-mono ${i === choice.move ? "outline outline-2 -outline-offset-2 outline-[var(--accent)]" : ""}`}>
              <span className="absolute left-0.5 top-0 text-[9px] text-muted">{i}</span>
              {c === "." ? <span className={`text-[12px] ${exact.get(i)! < Math.max(...exact.values()) ? "text-[var(--error)]" : ""}`}>{show(value.get(i)!)}</span> : <span className="font-sans text-xl font-medium">{c}</span>}
            </div>
          ))}
        </div>
        <div className="min-w-0 flex-1 overflow-x-auto">
          <table className="min-w-max font-mono text-xs">
            <thead>
              <tr className="text-left text-muted">
                <th className="pr-3 font-normal">{t("cell", "格")}</th>
                <th className="pr-3 font-normal">{t(`value at depth ${depth}`, `深度 ${depth} 的价值`)}</th>
                <th className="pr-3 font-normal">{t("exact minimax", "精确极小极大")}</th>
              </tr>
            </thead>
            <tbody>
              {choice.values.map((v) => (
                <tr key={v.move} className={`border-t border-line ${v.move === choice.move ? "text-accent" : ""}`}>
                  <td className="pr-3">{v.move}</td>
                  <td className="pr-3">{show(v.value)}</td>
                  <td className={`pr-3 ${exact.get(v.move)! < exact.get(best[0])! ? "text-[var(--error)]" : ""}`}>{resultName(exact.get(v.move)!, t)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-sm">
        {t(
          `${player} to move; values are from ${player}'s side (higher is better for ${player}, ±∞ a forced result). The open-lines score of this position is ${lines.x} − ${lines.o} = ${lines.score} for X. Searching ${depth} ${depth === 1 ? "ply" : "plies"} visits ${choice.nodes.toLocaleString("en-US")} positions and scores ${choice.evaluated.toLocaleString("en-US")} of them with the evaluation function. ${tied.length > 1 ? `Cells ${tied.join(", ")} tie at ${show(top)}, so cell ${choice.move} is played by the tie-break.` : `Cell ${choice.move} has the best value, ${show(top)}.`} It is ${ok ? "a minimax-optimal move" : `not optimal: with perfect play it ${exact.get(choice.move)! < 0 ? "loses" : "only draws"}, while cell ${best.join(" or ")} ${exact.get(best[0])! > 0 ? "wins" : "draws"}`}.`,
          `轮到 ${player}；价值从 ${player} 的角度计（越高对 ${player} 越好，±∞ 表示确定的结果）。这个局面的开放线得分对 X 为 ${lines.x} − ${lines.o} = ${lines.score}。搜索 ${depth} 层访问 ${choice.nodes.toLocaleString("en-US")} 个局面，其中 ${choice.evaluated.toLocaleString("en-US")} 个用评估函数打分。${tied.length > 1 ? `第 ${tied.join("、")} 格同为 ${show(top)}，按平分规则下第 ${choice.move} 格。` : `第 ${choice.move} 格价值最高，为 ${show(top)}。`}${ok ? "这是极小极大最优的着法" : `这不是最优着：双方完美对弈时它${exact.get(choice.move)! < 0 ? "会输" : "只能平"}，而第 ${best.join(" 或 ")} 格${exact.get(best[0])! > 0 ? "能赢" : "能平"}`}。`,
        )}
      </p>
      <p className="font-mono text-[11px] text-muted">{t("Values in red on the board and in the table mark moves that are worse than the best under exact minimax.", "棋盘和表格中红色的值表示在精确极小极大下比最佳着更差的着法。")}</p>
    </div>
  );
}

/** The recorded study: for each depth, optimal choices over every reachable position and results against perfect and random opponents. */
export function DlTable() {
  const { t } = useT();
  return (
    <div className="space-y-2" data-dl-table={DL_RECORDED.map((r) => `${r[0]}:${r[1]}/${r[3]}/${r[4]}/${r[6]}`).join(" ")}>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `each depth limit over all ${DL_POSITION_COUNT.toLocaleString("en-US")} reachable positions where the game is not over, then in games against a perfect player (minimax, lowest cell on ties) and ${DL_RANDOM_GAMES} games against a uniformly random player (seeds 15001–15100)`,
          `每个深度限制在全部 ${DL_POSITION_COUNT.toLocaleString("en-US")} 个可到达且未结束的局面上的表现，以及对完美玩家（极小极大，平分时下最小编号格）的对局和对均匀随机玩家的 ${DL_RANDOM_GAMES} 局（种子 15001–15100）`,
        )}
      </p>
      <div className="overflow-x-auto">
        <table className="min-w-max font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-3 font-normal">{t("depth", "深度")}</th>
              <th className="pr-3 font-normal">{t("optimal choices", "最优选择")}</th>
              <th className="pr-3 font-normal">{t("evaluated per move", "每步评估数")}</th>
              <th className="pr-3 font-normal">{t("vs perfect, as X", "对完美，执 X")}</th>
              <th className="pr-3 font-normal">{t("vs perfect, as O", "对完美，执 O")}</th>
              <th className="pr-3 font-normal">{t("vs random, as X: W/D/L", "对随机，执 X：胜/平/负")}</th>
              <th className="pr-3 font-normal">{t("vs random, as O: W/D/L", "对随机，执 O：胜/平/负")}</th>
            </tr>
          </thead>
          <tbody>
            {DL_RECORDED.map((r) => (
              <tr key={r[0]} className="border-t border-line">
                <td className="pr-3">{r[0]}</td>
                <td className="pr-3">
                  {r[1].toLocaleString("en-US")} ({((100 * r[1]) / DL_POSITION_COUNT).toFixed(1)}%)
                </td>
                <td className="pr-3">{r[2].toFixed(1)}</td>
                <td className="pr-3">{r[3] === "draw" ? t("draw", "平") : r[3] === "X" ? t("win", "胜") : t("loss", "负")}</td>
                <td className={`pr-3 ${r[4] === "X" ? "text-[var(--error)]" : ""}`}>{r[4] === "draw" ? t("draw", "平") : r[4] === "O" ? t("win", "胜") : t("loss", "负")}</td>
                <td className="pr-3">{r[5]}</td>
                <td className="pr-3">{r[6]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {t(
          "The share of optimal choices rises with depth, from 88.2% at depth 1 to every position from depth 6 on, yet the results do not rise with it. Against the perfect player only depths 4 and 5 lose, through the opening explained above. Against the random player, depths 4 and 5 as O lose more games (13 and 14 of 100) than depths 2 and 3 (2 each). A share of optimal choices counts every reachable position equally, while a game turns on the few positions it actually reaches, so one bad habit in a common position costs more than many small errors in rare ones. Optimal is not the same as best against this opponent: from depth 7 on every choice is optimal, yet against a random X the player wins 83 games of 100, fewer than the 94 at depth 3. Exact minimax scores every drawing move the same, 0, and takes the lowest cell, so it never prefers a move that gives a weak opponent more ways to go wrong. A plausible reason the shallow searches win more is that the open-lines score happens to favour such moves; minimax plays for the worst case, not for the opponent in front of it. The number of positions scored per move peaks at depth 6 and then falls, because more of the search reaches finished games, which need no evaluation.",
          "最优选择的比例随深度上升，从深度 1 的 88.2% 到深度 6 起的全部局面，但对局结果并没有随之上升。对完美玩家只有深度 4 和 5 会输，原因就是上面解释的开局。对随机玩家，深度 4 和 5 执 O 输的局数（100 局中 13 和 14 局）比深度 2 和 3（各 2 局）更多。最优选择比例把每个可到达局面同等计算，而一局棋取决于它实际走到的少数局面，所以在常见局面里的一个坏习惯，比在罕见局面里的许多小错代价更大。最优并不等于对这个对手最好：从深度 7 起每个选择都是最优的，但对随机的 X 只赢 100 局中的 83 局，少于深度 3 的 94 局。精确的极小极大给每个能平的着法同样的 0 分并下最小编号的格，所以从不偏好那些让弱对手有更多出错机会的着法。浅层搜索赢得更多的一个可能原因是开放线得分恰好偏好这类着法；极小极大针对最坏情况下棋，而不是针对眼前的对手。每步打分的局面数在深度 6 达到峰值然后下降，因为更多搜索到达了已结束的对局，它们不需要评估。",
        )}
      </p>
    </div>
  );
}
