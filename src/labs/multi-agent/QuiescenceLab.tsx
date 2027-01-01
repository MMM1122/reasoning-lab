"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { dlChoose, DL_POSITIONS, DL_RANDOM_GAMES, WIN, type DlPosition } from "@/lib/algorithms/depthLimited";
import { moveValues, optimalMoves, toMove } from "@/lib/algorithms/mcts";
import { qChoose, Q_DEPTHS, type QRow } from "@/lib/algorithms/quiescence";
import { DL_POSITION_COUNT } from "./DepthLimitedLab";

/** qRows() (recomputed by a unit test). */
export const Q_RECORDED: QRow[] = [
  { depth: 1, quiescence: false, optimal: 3986, meanNodes: 4.6, meanQNodes: 0, asX: "draw", asO: "draw", vsRandomX: [98, 2, 0], vsRandomO: [74, 10, 16] },
  { depth: 1, quiescence: true, optimal: 4453, meanNodes: 6.6, meanQNodes: 2.1, asX: "draw", asO: "draw", vsRandomX: [96, 4, 0], vsRandomO: [80, 19, 1] },
  { depth: 2, quiescence: false, optimal: 4297, meanNodes: 14.2, meanQNodes: 0, asX: "draw", asO: "draw", vsRandomX: [98, 2, 0], vsRandomO: [90, 8, 2] },
  { depth: 2, quiescence: true, optimal: 4512, meanNodes: 19, meanQNodes: 4.7, asX: "draw", asO: "draw", vsRandomX: [99, 1, 0], vsRandomO: [93, 7, 0] },
  { depth: 3, quiescence: false, optimal: 4420, meanNodes: 37.1, meanQNodes: 0, asX: "draw", asO: "draw", vsRandomX: [100, 0, 0], vsRandomO: [94, 4, 2] },
  { depth: 3, quiescence: true, optimal: 4516, meanNodes: 47, meanQNodes: 9.9, asX: "draw", asO: "X", vsRandomX: [97, 3, 0], vsRandomO: [76, 18, 6] },
  { depth: 4, quiescence: false, optimal: 4483, meanNodes: 83, meanQNodes: 0, asX: "draw", asO: "X", vsRandomX: [100, 0, 0], vsRandomO: [77, 10, 13] },
  { depth: 4, quiescence: true, optimal: 4520, meanNodes: 99.1, meanQNodes: 16, asX: "draw", asO: "draw", vsRandomX: [100, 0, 0], vsRandomO: [91, 9, 0] },
  { depth: 5, quiescence: false, optimal: 4506, meanNodes: 160.5, meanQNodes: 0, asX: "draw", asO: "X", vsRandomX: [100, 0, 0], vsRandomO: [79, 7, 14] },
  { depth: 5, quiescence: true, optimal: 4520, meanNodes: 183.7, meanQNodes: 23.2, asX: "draw", asO: "draw", vsRandomX: [100, 0, 0], vsRandomO: [83, 17, 0] },
  { depth: 6, quiescence: false, optimal: 4520, meanNodes: 263.9, meanQNodes: 0, asX: "draw", asO: "draw", vsRandomX: [99, 1, 0], vsRandomO: [91, 9, 0] },
  { depth: 6, quiescence: true, optimal: 4520, meanNodes: 286.2, meanQNodes: 22.3, asX: "draw", asO: "draw", vsRandomX: [100, 0, 0], vsRandomO: [83, 17, 0] },
];

type T = (en: string, zh: string) => string;
const show = (v: number) => (Math.abs(v) === WIN ? (v > 0 ? "+∞" : "−∞") : v > 0 ? `+${v}` : v < 0 ? `−${-v}` : "0");
const resultName = (v: number, t: T) => (v > 0 ? t("win", "胜") : v < 0 ? t("loss", "负") : t("draw", "平"));
const gameName = (r: QRow["asX"], mine: "X" | "O", t: T) => (r === "draw" ? t("draw", "平") : r === mine ? t("win", "胜") : t("loss", "负"));
const POSITION_KEYS = Object.keys(DL_POSITIONS) as DlPosition[];

/** Quiescence search: do not score a position at the depth limit while a win is one move away. */
export function QuiescenceLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const at = (d: number, q: boolean) => Q_RECORDED.find((r) => r.depth === d && r.quiescence === q);
  const p4 = at(4, false);
  const q4 = at(4, true);
  const answer = !q4 ? 0 : q4.asO !== "draw" ? 0 : q4.optimal === DL_POSITION_COUNT ? 1 : 2;
  return (
    <div className="mt-8 space-y-3 border-t border-line pt-4" data-qs-lab>
      <h3 className="font-medium">{t("Quiescence search: do not stop in the middle of a fight", "静态搜索：不要在交战中途停下")}</h3>
      <p className="text-sm">
        {t(
          "A depth-limited search scores the positions at its limit with an evaluation function, and the open-lines score knows nothing about a line that is one move from completion. A position where the player to move is about to win, or must block at once, is not a calm moment to judge; the value can swing completely on the very next move. This is the horizon effect: the search cannot see past its limit, so a loss just beyond it looks fine. Quiescence search keeps going at the limit while the position is not quiet, looking only at the forcing moves, and applies the evaluation once nothing is pending.",
          "深度受限搜索在限制处用评估函数给局面打分，而开放线得分对于只差一步就连成的线一无所知。轮到走的一方马上就要赢、或者必须立刻堵的局面，不是做判断的平静时刻；下一步就可能完全翻转价值。这就是地平线效应（horizon effect）：搜索看不到限制之外，所以刚好在限制之外的失败看起来没问题。静态搜索（quiescence search）在限制处只要局面不平静就继续，只看强制性的着法，等到没有悬而未决的威胁时才使用评估。",
        )}
      </p>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Searching on past the depth limit until the position is quiet is the idea Shannon described for chess in "Programming a computer for playing chess" (Philosophical Magazine, 1950). Here a position at the limit is not quiet when a line is one move from completion: if the player to move can complete one, it counts as their win; if only the opponent can, the blocking moves are searched (every other move loses at once), with no depth limit, until the position is quiet or decided. Above the limit the search is the depth-limited minimax above, with the same open-lines evaluation and tie-break (lowest cell).`,
          `在深度限制之外继续搜索、直到局面平静，是 Shannon 在《Programming a computer for playing chess》（Philosophical Magazine，1950）中为国际象棋描述的思想。这里，限制处的局面若有一条线只差一步就连成，就不平静：如果轮到走的一方能连成，算作他们赢；如果只有对手能连成，就搜索堵的着法（其他着法都会立刻输），不设深度限制，直到局面平静或胜负已定。限制以上的搜索就是上面的深度受限极小极大，使用同样的开放线评估和平分规则（最小编号的格）。`,
        )}
      </p>
      <QuiescenceExplorer />
      {p4 && q4 && (
        <Predict
          question={{
            en: `With a depth limit of 4, the plain search loses as O against perfect play and picks a minimax-optimal move in ${p4.optimal.toLocaleString("en-US")} of the ${DL_POSITION_COUNT.toLocaleString("en-US")} positions. Quiescence searches ${Math.round((100 * (q4.meanNodes - p4.meanNodes)) / p4.meanNodes)}% more positions per move at that limit. What does it buy?`,
            zh: `深度限制为 4 时，普通搜索作为 O 对完美对手会输，在 ${DL_POSITION_COUNT.toLocaleString("en-US")} 个局面中有 ${p4.optimal.toLocaleString("en-US")} 个选出极小极大最优着。在这个限制下，静态搜索每步多搜索 ${Math.round((100 * (q4.meanNodes - p4.meanNodes)) / p4.meanNodes)}% 的局面。它换来了什么？`,
          }}
          options={[
            { en: "Nothing decisive: it still loses as O", zh: "没有决定性的改变：作为 O 仍然会输" },
            { en: "It draws, and chooses an optimal move in every position", zh: "它能平，而且在每个局面都选出最优着" },
            { en: "It draws, but still errs in some positions", zh: "它能平，但在一些局面仍会出错" },
          ]}
          answer={answer}
          explanation={{
            en: `It draws as O, and its choice is minimax-optimal in ${q4.optimal.toLocaleString("en-US")} of ${DL_POSITION_COUNT.toLocaleString("en-US")} positions, at ${q4.meanNodes} positions per move against ${p4.meanNodes}. The only change is at the leaves: where a win or a forced block was pending, it follows the forced moves instead of scoring the position there. It is not a free lunch at every limit: see the table.`,
            zh: `它作为 O 能平，在 ${DL_POSITION_COUNT.toLocaleString("en-US")} 个局面中有 ${q4.optimal.toLocaleString("en-US")} 个选出极小极大最优着，每步搜索 ${q4.meanNodes} 个局面，而普通搜索为 ${p4.meanNodes} 个。唯一的改变在叶局面：在有胜着或必须立刻堵的地方，它沿着强制着法走下去，而不是在那里给局面打分。但并不是在每个限制下都白占便宜：见表格。`,
          }}
          onReveal={() => setRevealed(true)}
        />
      )}
      {revealed && <QuiescenceTable />}
    </div>
  );
}

export function QuiescenceExplorer({ initial = "corner" as DlPosition, initialDepth = 4 }) {
  const { t } = useT();
  const [pos, setPos] = useState<DlPosition>(initial);
  const [depth, setDepth] = useState(initialDepth);
  const board = DL_POSITIONS[pos];
  const plain = useMemo(() => dlChoose(board, depth), [board, depth]);
  const quiet = useMemo(() => qChoose(board, depth), [board, depth]);
  const exact = useMemo(() => new Map(moveValues(board).map((m) => [m.move, m.value])), [board]);
  const best = optimalMoves(board);
  const bestValue = exact.get(best[0])!;
  const player = toMove(board);
  const qv = new Map(quiet.values.map((v) => [v.move, v.value]));
  const names: Record<DlPosition, string> = {
    corner: t("X took a corner (O to move)", "X 占了角（轮到 O）"),
    fork: t("X holds two corners (O to move)", "X 占了两个对角（轮到 O）"),
    block: t("X threatens a row (O to move)", "X 威胁一行（轮到 O）"),
    empty: t("empty board (X to move)", "空棋盘（轮到 X）"),
  };
  const verdict = (m: number) => (best.includes(m) ? t("optimal", "最优") : t(`not optimal (${resultName(exact.get(m)!, t)} with perfect play)`, `非最优（完美对弈下${resultName(exact.get(m)!, t)}）`));
  return (
    <div className="space-y-2 border border-line p-3" data-qs={`${pos}|${depth}|${plain.move}|${quiet.move}|${plain.nodes}|${quiet.nodes}|${quiet.qNodes}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5">
          <span className="font-mono text-muted">{t("quiescence position", "静态搜索局面")}</span>
          <select className={`${selectClass} max-w-full`} value={pos} onChange={(e) => setPos(e.target.value as DlPosition)}>
            {POSITION_KEYS.map((k) => (
              <option key={k} value={k}>
                {names[k]}
              </option>
            ))}
          </select>
        </label>
        <div className="w-44">
          <Slider label={t("quiescence depth limit", "静态搜索深度限制")} value={depth} min={1} max={Q_DEPTHS[Q_DEPTHS.length - 1]} onChange={setDepth} />
        </div>
      </div>
      <div className="flex flex-wrap items-start gap-4">
        <div className="grid shrink-0 grid-cols-3 gap-0.5 bg-line p-0.5" role="img" aria-label={t(`Board with each empty cell's value at depth ${depth}, plain and with quiescence`, `棋盘，每个空格标出深度 ${depth} 时普通搜索和静态搜索的价值`)}>
          {[...board].map((c, i) => (
            <div key={i} className={`relative flex h-14 w-14 flex-col items-center justify-center bg-surface font-mono ${i === quiet.move ? "outline outline-2 -outline-offset-2 outline-[var(--accent)]" : ""}`}>
              <span className="absolute left-0.5 top-0 text-[9px] text-muted">{i}</span>
              {c === "." ? (
                <span className={`text-[12px] ${exact.get(i)! < bestValue ? "text-[var(--error)]" : ""}`}>{show(qv.get(i)!)}</span>
              ) : (
                <span className="font-sans text-xl font-medium">{c}</span>
              )}
            </div>
          ))}
        </div>
        <div className="min-w-0 flex-1 overflow-x-auto" tabIndex={0} role="region" aria-label={t("move values, plain and with quiescence", "着法价值：普通搜索与静态搜索")}>
          <table className="min-w-max font-mono text-xs">
            <thead>
              <tr className="text-left text-muted">
                <th className="pr-3 font-normal">{t("cell", "格")}</th>
                <th className="pr-3 font-normal">{t("plain", "普通")}</th>
                <th className="pr-3 font-normal">{t("quiescence", "静态搜索")}</th>
                <th className="pr-3 font-normal">{t("exact minimax", "精确极小极大")}</th>
              </tr>
            </thead>
            <tbody>
              {plain.values.map((v) => (
                <tr key={v.move} className="border-t border-line">
                  <td className="pr-3">{v.move}</td>
                  <td className={`pr-3 ${v.move === plain.move ? "font-bold" : ""}`}>{show(v.value)}</td>
                  <td className={`pr-3 ${v.move === quiet.move ? "font-bold" : ""}`}>{show(qv.get(v.move)!)}</td>
                  <td className={`pr-3 ${exact.get(v.move)! < bestValue ? "text-[var(--error)]" : ""}`}>{resultName(exact.get(v.move)!, t)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Values from ${player}'s side (±∞: a forced result); the board shows the quiescence values, with its move outlined; bold in the table: each search's choice; red: worse than the best move under exact minimax.`,
          `价值从 ${player} 的角度计（±∞：确定的结果）；棋盘显示静态搜索的价值，并描出它的着法；表格中加粗的是各搜索的选择；红色：在精确极小极大下比最佳着更差。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          `At a limit of ${depth}, the plain search plays cell ${plain.move}, ${verdict(plain.move)}, after visiting ${plain.nodes.toLocaleString("en-US")} positions. With quiescence it plays cell ${quiet.move}, ${verdict(quiet.move)}, after visiting ${quiet.nodes.toLocaleString("en-US")}, of which ${quiet.qNodes.toLocaleString("en-US")} lie beyond the limit.`,
          `在限制为 ${depth} 时，普通搜索访问 ${plain.nodes.toLocaleString("en-US")} 个局面后下第 ${plain.move} 格，${verdict(plain.move)}。加上静态搜索后，它访问 ${quiet.nodes.toLocaleString("en-US")} 个局面（其中 ${quiet.qNodes.toLocaleString("en-US")} 个在限制之外）后下第 ${quiet.move} 格，${verdict(quiet.move)}。`,
        )}
      </p>
    </div>
  );
}

export function QuiescenceTable({ rows = Q_RECORDED }: { rows?: QRow[] }) {
  const { t } = useT();
  const head = "pr-3 font-normal";
  const at = (d: number, q: boolean) => rows.find((r) => r.depth === d && r.quiescence === q)!;
  const depths = [...new Set(rows.map((r) => r.depth))];
  const extra = depths.map((d) => Math.round((100 * (at(d, true).meanNodes - at(d, false).meanNodes)) / at(d, false).meanNodes));
  const moreO = depths.filter((d) => at(d, true).vsRandomO[0] > at(d, false).vsRandomO[0]);
  const fewerO = depths.filter((d) => at(d, true).vsRandomO[0] < at(d, false).vsRandomO[0]);
  const allFrom = depths.find((d) => depths.every((e) => e < d || at(e, true).optimal === DL_POSITION_COUNT));
  return (
    <div className="space-y-2" data-qs-table={rows.map((r) => `${r.depth}${r.quiescence ? "q" : "p"}:${r.optimal}/${r.meanNodes}/${r.asX}/${r.asO}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("quiescence comparison table", "静态搜索对比表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-36`}>{t("depth limit", "深度限制")}</th>
              <th className={head}>{t("search", "搜索")}</th>
              <th className={head}>{t(`optimal moves (of ${DL_POSITION_COUNT.toLocaleString("en-US")})`, `最优着（共 ${DL_POSITION_COUNT.toLocaleString("en-US")}）`)}</th>
              <th className={head}>{t("positions per move", "每步局面数")}</th>
              <th className={head}>{t("beyond the limit", "限制之外")}</th>
              <th className={head}>{t("vs perfect as X / O", "对完美对手 作 X / O")}</th>
              <th className={head}>{t("vs random as X", "对随机 作 X")}</th>
              <th className={head}>{t("vs random as O", "对随机 作 O")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.depth}${r.quiescence}`} className={`border-t border-line ${r.quiescence ? "" : "text-muted"}`}>
                <td className="pr-3">{r.depth}</td>
                <td className="pr-3">{r.quiescence ? t("quiescence", "静态搜索") : t("plain", "普通")}</td>
                <td className="pr-3">{r.optimal.toLocaleString("en-US")}</td>
                <td className="pr-3">{r.meanNodes}</td>
                <td className="pr-3">{r.meanQNodes}</td>
                <td className="whitespace-nowrap pr-3">
                  {gameName(r.asX, "X", t)} / {gameName(r.asO, "O", t)}
                </td>
                <td className="pr-3">{r.vsRandomX.join("/")}</td>
                <td className="pr-3">{r.vsRandomO.join("/")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `Every reachable unfinished position; mean positions visited per move (the part beyond the depth limit in its own column); one game each way against a perfect player; and wins/draws/losses in ${DL_RANDOM_GAMES} games against a uniformly random opponent, with the same seeds as the table above.`,
          `所有可达的未结束局面；每步平均访问的局面数（限制之外的部分单独一列）；对完美对手先后手各一局；以及对均匀随机对手的 ${DL_RANDOM_GAMES} 局的胜/平/负，种子与上面的表格相同。`,
        )}
      </p>
      {rows.length === 12 && (
        <p className="text-sm">
          {t(
            `Quiescence never lowers the number of optimal choices and raises it wherever the plain search falls short (at 1: ${at(1, false).optimal.toLocaleString("en-US")} to ${at(1, true).optimal.toLocaleString("en-US")}) and makes them all optimal from a limit of ${allFrom}, at ${Math.min(...extra)}% to ${Math.max(...extra)}% more positions per move; it turns the losses as O at limits 4 and 5 into draws. But at a limit of 3 it loses as O where the plain search draws: after X's corner it answers on an edge, one of only ${(DL_POSITION_COUNT - at(3, true).optimal).toLocaleString("en-US")} positions where it errs, and that one lies on the perfect player's path. Its leaves are different positions from the plain search's, and the open-lines score can mislead at those too; resolving threats does not make the evaluation right. Against a random opponent the results move both ways: as O, quiescence wins more games at limits ${moreO.join(", ")} and fewer at ${fewerO.join(", ")}; an optimal move keeps the game-theoretic result, which is not the same as maximising the chance that a weak opponent errs.`,
            `静态搜索从不减少最优选择的数量，并在普通搜索不足之处都提高了它（限制 1：从 ${at(1, false).optimal.toLocaleString("en-US")} 到 ${at(1, true).optimal.toLocaleString("en-US")}），从限制 ${allFrom} 起全部最优，每步多搜索 ${Math.min(...extra)}% 到 ${Math.max(...extra)}% 的局面；它把限制 4 和 5 下作为 O 的失败变成了平局。但在限制 3 下，它作为 O 会输，而普通搜索能平：X 占角之后它应在边上，这是它出错的仅 ${(DL_POSITION_COUNT - at(3, true).optimal).toLocaleString("en-US")} 个局面之一，而恰好在完美对手的路线上。它的叶局面与普通搜索的不同，开放线得分在这些局面上同样可能误导；算清威胁并不能让评估变对。对随机对手的结果有升有降：作为 O，静态搜索在限制 ${moreO.join("、")} 下赢得更多，在 ${fewerO.join("、")} 下更少；最优着保持博弈论结果，这与最大化弱对手犯错的机会不是一回事。`,
          )}
        </p>
      )}
    </div>
  );
}
