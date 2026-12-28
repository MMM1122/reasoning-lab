"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { minimaxNodes, MOVE_ORDERS, ORDER_POSITIONS, rootRun, type MoveOrder, type OrderPosition } from "@/lib/algorithms/moveOrder";
import { toMove } from "@/lib/algorithms/mcts";

/** orderTable(): total nodes over the positions after 0–3 moves; recomputed by a unit test. */
export const ORDER_RECORDED: { plies: number; positions: number; minimax: number; nodes: Record<MoveOrder, number> }[] = [
  { plies: 0, positions: 1, minimax: 549946, nodes: { natural: 18297, heuristic: 5535, best: 2312, worst: 198837 } },
  { plies: 1, positions: 9, minimax: 549945, nodes: { natural: 30709, heuristic: 13085, best: 5943, worst: 233371 } },
  { plies: 2, positions: 72, minimax: 549936, nodes: { natural: 61578, heuristic: 37963, best: 19706, worst: 288188 } },
  { plies: 3, positions: 252, minimax: 274932, nodes: { natural: 67150, heuristic: 47065, best: 23867, worst: 182190 } },
];

const POSITION_KEYS = Object.keys(ORDER_POSITIONS) as OrderPosition[];
const fmt = (n: number) => n.toLocaleString("en-US");
const pct = (a: number, b: number) => `${((100 * a) / b).toFixed(1)}%`;

export const orderName = (o: MoveOrder, t: (en: string, zh: string) => string) =>
  o === "natural" ? t("natural (cells 0–8)", "自然顺序（第 0–8 格）") : o === "heuristic" ? t("open lines first", "开放线优先") : o === "best" ? t("best first (oracle)", "最佳优先（神谕）") : t("worst first (oracle)", "最差优先（神谕）");

/** How the order in which moves are tried changes the work alpha-beta does, on the whole tic-tac-toe tree. */
export function MoveOrderLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const root = ORDER_RECORDED[0];
  const share = root.nodes.natural / root.minimax;
  return (
    <div className="space-y-3" data-order-lab>
      <h3 className="font-medium">{t("Move ordering: how much alpha-beta prunes depends on which move it tries first", "着法排序（move ordering）：alpha-beta 剪掉多少取决于先试哪个着法")}</h3>
      <p className="text-sm">
        {t(
          "Alpha-beta returns the same root value as minimax whatever order it tries the moves in (with the full window (−∞, +∞) at the root), but the work it saves depends on that order. A cut-off happens when one reply already proves a move worse than an alternative found earlier, so the sooner the strong moves are searched, the narrower the window (α, β) and the more of the rest is skipped. Here the whole tic-tac-toe tree is searched to the end, with values +1 (X wins), 0 (draw) and −1 (O wins), in four orders: cells in natural order; best first by the open-lines score one move ahead, a cheap guess; and best first or worst first by the exact minimax value, two oracles that no real program has but that mark the best and worst cases.",
          "无论按什么顺序尝试着法，alpha-beta 返回的根值都与极小极大相同（根节点用完整窗口 (−∞, +∞)），但它节省的工作量取决于这个顺序。当一个应着已经证明某着法比先前找到的另一着法差时，就发生剪枝（cut-off），所以强着法越早被搜索，窗口 (α, β) 越窄，余下的部分跳过得越多。这里把整棵井字棋树搜索到终局，价值为 +1（X 胜）、0（平）和 −1（O 胜），用四种顺序：按格子的自然顺序；按向前看一步的开放线得分最佳优先，这是一种廉价的猜测；以及按精确极小极大值的最佳优先或最差优先，这两种神谕（oracle）真实程序没有，但标出了最好和最坏的情形。",
        )}
      </p>
      <OrderExplorer />
      <Predict
        question={{
          en: `From the empty board, plain minimax visits all ${fmt(root.minimax)} positions of the game tree. How many does alpha-beta visit with the moves tried in natural order (cell 0 first)?`,
          zh: `从空棋盘出发，普通极小极大访问博弈树的全部 ${fmt(root.minimax)} 个局面。按自然顺序（先试第 0 格）尝试着法时，alpha-beta 访问多少个？`,
        }}
        options={[
          { en: "About half", zh: "约一半" },
          { en: "About a tenth", zh: "约十分之一" },
          { en: "Under 5%", zh: "不到 5%" },
        ]}
        answer={share < 0.05 ? 2 : share < 0.2 ? 1 : 0}
        explanation={{
          en: `${fmt(root.nodes.natural)}, ${pct(root.nodes.natural, root.minimax)} of the tree. Tic-tac-toe is a draw, and once one reply holds a move to a draw, every alternative that cannot do better is cut after its first refutation. Better ordering helps a lot more: open lines first visits ${fmt(root.nodes.heuristic)} and the best-first oracle ${fmt(root.nodes.best)}. Even the worst order prunes, visiting ${fmt(root.nodes.worst)}: with only three possible values a window often closes with α = β, and three in four of its cut-offs are of that kind.`,
          zh: `${fmt(root.nodes.natural)} 个，占整棵树的 ${pct(root.nodes.natural, root.minimax)}。井字棋是平局，一旦某个应着把一个着法压到平局，每个无法更好的备选着法在第一次被驳倒后就被剪掉。更好的排序帮助大得多：开放线优先访问 ${fmt(root.nodes.heuristic)} 个，最佳优先神谕 ${fmt(root.nodes.best)} 个。即使最差顺序也会剪枝，访问 ${fmt(root.nodes.worst)} 个：价值只有三种，窗口常常在 α = β 时关闭，它的剪枝有四分之三属于这种情况。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <OrderTable />}
    </div>
  );
}

const valueText = (v: number, t: (en: string, zh: string) => string) => (v > 0 ? t("+1 X wins", "+1 X 胜") : v < 0 ? t("−1 O wins", "−1 O 胜") : t("0 draw", "0 平"));
const sv = (v: number) => (v === Infinity ? "+∞" : v === -Infinity ? "−∞" : v > 0 ? `+${v}` : v < 0 ? `−${-v}` : "0");

/** Alpha-beta at the root of one position: the order the moves are tried in, the window each gets, and the nodes below it. */
export function OrderExplorer({ initial = "corner", initialOrder = "natural" }: { initial?: OrderPosition; initialOrder?: MoveOrder }) {
  const { t } = useT();
  const [pos, setPos] = useState<OrderPosition>(initial);
  const [order, setOrder] = useState<MoveOrder>(initialOrder);
  const board = ORDER_POSITIONS[pos];
  const run = useMemo(() => rootRun(board, order), [board, order]);
  const total = useMemo(() => minimaxNodes(board), [board]);
  const player = toMove(board);
  const names: Record<OrderPosition, string> = {
    empty: t("empty board (X to move)", "空棋盘（轮到 X）"),
    corner: t("X took a corner (O to move)", "X 占了角（轮到 O）"),
    centre: t("X took the centre (O to move)", "X 占了中心（轮到 O）"),
    midgame: t("X holds two corners (O to move)", "X 占了两个对角（轮到 O）"),
  };
  const bounds = run.children.filter((c) => c.kind !== "exact").length;
  return (
    <div className="space-y-2 border border-line p-3" data-order={`${pos}|${order}|${run.nodes}|${run.cutoffs}|${run.children.map((c) => c.move).join(",")}|${bounds}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("position", "局面")}</span>
          <select className={selectClass} value={pos} onChange={(e) => setPos(e.target.value as OrderPosition)}>
            {POSITION_KEYS.map((k) => (
              <option key={k} value={k}>
                {names[k]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("move order", "着法顺序")}</span>
          <select className={selectClass} value={order} onChange={(e) => setOrder(e.target.value as MoveOrder)}>
            {MOVE_ORDERS.map((o) => (
              <option key={o} value={o}>
                {orderName(o, t)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-start gap-4">
        <div className="grid shrink-0 grid-cols-3 gap-0.5 bg-line p-0.5" role="img" aria-label={t(`Board with the order in which ${player}'s moves are tried`, `棋盘，标出 ${player} 的着法被尝试的顺序`)}>
          {[...board].map((c, i) => {
            const k = run.children.findIndex((ch) => ch.move === i);
            return (
              <div key={i} className="relative flex h-14 w-14 flex-col items-center justify-center bg-surface font-mono">
                <span className="absolute left-0.5 top-0 text-[9px] text-muted">{i}</span>
                {c === "." ? <span className="text-[13px] text-accent">#{k + 1}</span> : <span className="font-sans text-xl font-medium">{c}</span>}
              </div>
            );
          })}
        </div>
        <div className="min-w-0 flex-1 overflow-x-auto">
          <table className="min-w-max font-mono text-xs">
            <thead>
              <tr className="text-left text-muted">
                <th className="pr-3 font-normal">#</th>
                <th className="pr-3 font-normal">{t("cell", "格")}</th>
                <th className="pr-3 font-normal">{t("window (α, β)", "窗口 (α, β)")}</th>
                <th className="pr-3 font-normal">{t("returned", "返回值")}</th>
                <th className="pr-3 font-normal">{t("exact", "精确值")}</th>
                <th className="pr-3 font-normal">{t("nodes", "节点")}</th>
              </tr>
            </thead>
            <tbody>
              {run.children.map((c, k) => (
                <tr key={c.move} className="border-t border-line">
                  <td className="pr-3">{k + 1}</td>
                  <td className="pr-3">{c.move}</td>
                  <td className="pr-3">
                    ({sv(c.alpha)}, {sv(c.beta)})
                  </td>
                  <td className={`pr-3 ${c.kind !== "exact" ? "text-warn" : ""}`}>
                    {c.kind === "upper" ? "≤ " : c.kind === "lower" ? "≥ " : ""}
                    {sv(c.value)}
                  </td>
                  <td className="pr-3">{valueText(c.exact, t)}</td>
                  <td className="pr-3">{fmt(c.nodes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-sm">
        {t(
          `${player} to move. Alpha-beta visits ${fmt(run.nodes)} positions, ${pct(run.nodes, total)} of the ${fmt(total)} that plain minimax visits, with ${fmt(run.cutoffs)} cut-offs below the root, and returns ${sv(run.value)}, the same as minimax. ${bounds ? `${bounds} of the ${run.children.length} moves were searched with a window that their true value lies outside, so the search stopped as soon as it proved that, returning only a bound (in amber): the move cannot be better for ${player} than the one already found, and that is all the root needs to know.` : `Every move's value came back exact: no move was searched with a window it falls outside.`}`,
          `轮到 ${player}。alpha-beta 访问 ${fmt(run.nodes)} 个局面，是普通极小极大访问的 ${fmt(total)} 个的 ${pct(run.nodes, total)}，根以下有 ${fmt(run.cutoffs)} 次剪枝，返回 ${sv(run.value)}，与极小极大相同。${bounds ? `${run.children.length} 个着法中有 ${bounds} 个的真实价值落在搜索它时所用的窗口之外，所以搜索一证明这一点就停下，只返回一个界（琥珀色）：这个着法对 ${player} 不可能比已经找到的更好，而根节点只需要知道这一点。` : "每个着法的价值都是精确返回的：没有着法的价值落在搜索它的窗口之外。"}`,
        )}
      </p>
      <p className="font-mono text-[11px] text-muted">{t("Values are from X's side: X maximises, O minimises. #k on the board is the order in which the root tries that cell.", "价值从 X 的角度计：X 取最大，O 取最小。棋盘上的 #k 是根节点尝试该格的顺序。")}</p>
    </div>
  );
}

/** The recorded totals over the positions after 0 to 3 moves. */
export function OrderTable() {
  const { t } = useT();
  const root = ORDER_RECORDED[0];
  return (
    <div className="space-y-2" data-order-table={ORDER_RECORDED.map((r) => `${r.plies}:${r.minimax}/${MOVE_ORDERS.map((o) => r.nodes[o]).join("/")}`).join(" ")}>
      <p className="font-mono text-[11px] text-muted">
        {t(
          "positions visited, summed over every position (game not over, repeats merged) reached after 0 to 3 moves, each searched to the end of the game",
          "访问的局面数，对 0 到 3 步后到达的每个局面（对局未结束，重复的合并）求和，每个都搜索到终局",
        )}
      </p>
      <div className="overflow-x-auto">
        <table className="min-w-max font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-3 font-normal">{t("moves played", "已走步数")}</th>
              <th className="pr-3 font-normal">{t("positions", "局面数")}</th>
              <th className="pr-3 font-normal">{t("minimax", "极小极大")}</th>
              {(["worst", "natural", "heuristic", "best"] as MoveOrder[]).map((o) => (
                <th key={o} className="pr-3 font-normal">
                  {orderName(o, t)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ORDER_RECORDED.map((r) => (
              <tr key={r.plies} className="border-t border-line">
                <td className="pr-3">{r.plies}</td>
                <td className="pr-3">{r.positions}</td>
                <td className="pr-3">{fmt(r.minimax)}</td>
                {(["worst", "natural", "heuristic", "best"] as MoveOrder[]).map((o) => (
                  <td key={o} className="pr-3">
                    {fmt(r.nodes[o])} ({pct(r.nodes[o], r.minimax)})
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {t(
          `Ordering matters by more than a factor of 80 on the full tree: from the empty board the worst order visits ${fmt(root.nodes.worst)} positions and the best ${fmt(root.nodes.best)}. The one-move open-lines guess recovers much of that gap, ${fmt(root.nodes.heuristic)} against ${fmt(root.nodes.natural)} in natural order, which is why real game programs spend effort on ordering (searching the previous iteration's best move first, for example). For a uniform tree with b moves at every node and depth d, perfect ordering lets alpha-beta look at about b^(d/2) leaves instead of b^d, roughly the square root; tic-tac-toe's tree is not uniform, and here the best order visits about three times √${fmt(root.minimax)} ≈ ${fmt(Math.round(Math.sqrt(root.minimax)))}. The oracle orders use the exact values the search is trying to find, so they only bound what any ordering could achieve.`,
          `在整棵树上排序的影响超过 80 倍：从空棋盘出发，最差顺序访问 ${fmt(root.nodes.worst)} 个局面，最佳顺序 ${fmt(root.nodes.best)} 个。向前看一步的开放线猜测弥补了大部分差距，访问 ${fmt(root.nodes.heuristic)} 个，自然顺序为 ${fmt(root.nodes.natural)} 个，这就是真实的博弈程序在排序上下功夫的原因（例如先搜索上一轮迭代的最佳着法）。对每个节点都有 b 个着法、深度为 d 的均匀树，完美排序让 alpha-beta 只看约 b^(d/2) 个叶子而不是 b^d 个，大致是平方根；井字棋的树并不均匀，这里最佳顺序访问的数量约为 √${fmt(root.minimax)} ≈ ${fmt(Math.round(Math.sqrt(root.minimax)))} 的三倍。神谕顺序用的正是搜索要找的精确值，所以它们只是给出任何排序所能达到的界限。`,
        )}
      </p>
    </div>
  );
}
