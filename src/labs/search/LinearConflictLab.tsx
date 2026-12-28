"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { manhattan, misplaced, neighbours8, GOAL8, type Board } from "@/lib/algorithms/puzzle8";
import { astarLc, lineConflicts, linearConflict, pairwiseConflict, LC_HEURISTICS, type LcHeuristic } from "@/lib/algorithms/linearConflict";

export const LC_NAMES: Record<LcHeuristic, { en: string; zh: string }> = {
  misplaced: { en: "misplaced tiles", zh: "错位棋子数" },
  manhattan: { en: "Manhattan distance", zh: "曼哈顿距离" },
  linear: { en: "linear conflict", zh: "线性冲突" },
  pairwise: { en: "2 per conflicting pair (not admissible)", zh: "每对冲突加 2（不可采纳）" },
};

export const LC_BOARDS: { board: Board; en: string; zh: string }[] = [
  { board: "321465780", en: "a reversed top row", zh: "顶行反序" },
  { board: "132465780", en: "two swapped pairs", zh: "两对互换" },
  { board: "087654321", en: "everything reversed (pair counting overestimates)", zh: "全部反序（按对计数会高估）" },
  { board: "430216758", en: "a scramble 8 slides from the goal", zh: "离目标 8 步的打乱棋盘" },
  { board: "425871063", en: "a scramble 16 slides from the goal", zh: "离目标 16 步的打乱棋盘" },
  { board: "740816532", en: "a scramble 24 slides from the goal", zh: "离目标 24 步的打乱棋盘" },
];

/** Mean expansions of A* over ten boards per optimal depth: [depth, misplaced, Manhattan, linear conflict, pairwise, boards where pairwise returned a longer path]; recomputed by a unit test. */
export const LC_RECORDED: [number, number, number, number, number, number][] = [
  [8, 14.2, 9.8, 9.8, 9.8, 0],
  [12, 66, 17.7, 15.5, 15.5, 0],
  [16, 459.1, 123.9, 78.2, 77.1, 0],
  [20, 2646.8, 345.4, 170.5, 168.7, 0],
  [24, 12228.2, 791.8, 398, 387.2, 0],
];
/** Over all 181,440 solvable boards: [heuristic, boards overestimated, inconsistent moves, mean h / h*, boards where h = h*]; recomputed by a unit test. */
export const LC_STATS: [LcHeuristic, number, number, number, number][] = [
  ["misplaced", 0, 0, 0.3311, 79],
  ["manhattan", 0, 0, 0.642, 2351],
  ["linear", 0, 0, 0.6924, 2914],
  ["pairwise", 7, 1800, 0.6945, 2989],
];

const fmt = (x: number) => (x >= 100 ? Math.round(x).toLocaleString("en-US") : String(x));

/** A board you can slide, with its line conflicts marked. */
export function ConflictExplorer({ initialBoard = LC_BOARDS[0].board }: { initialBoard?: Board }) {
  const { t, tb } = useT();
  const [board, setBoard] = useState<Board>(initialBoard);
  const [runs, setRuns] = useState<Record<LcHeuristic, number> | null>(null);
  const lines = useMemo(() => lineConflicts(board), [board]);
  const exact = useMemo(() => astarLc(board, "linear").cost, [board]);
  const removed = new Set(lines.flatMap((l) => l.removed));
  const inConflict = new Set(lines.flatMap((l) => l.pairs.flat()));
  const blank = board.indexOf("0");
  const slides = neighbours8(board);
  const m = manhattan(board),
    lc = linearConflict(board),
    pw = pairwiseConflict(board);
  const preset = LC_BOARDS.find((b) => b.board === board);
  const lineName = (l: (typeof lines)[number]) => (l.kind === "row" ? t(`row ${l.index + 1}`, `第 ${l.index + 1} 行`) : t(`column ${l.index + 1}`, `第 ${l.index + 1} 列`));
  const slide = (i: number) => {
    const a = board.split("");
    [a[blank], a[i]] = [a[i], a[blank]];
    const nb = a.join("");
    if (slides.includes(nb)) {
      setBoard(nb);
      setRuns(null);
    }
  };
  return (
    <div className="space-y-2 border border-line p-3" data-lc={`${board}|${misplaced(board)}|${m}|${lc}|${pw}|${exact}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5">
          <span className="font-mono text-muted">{t("board", "棋盘")}</span>
          <select
            className={`${selectClass} max-w-full`}
            value={preset ? board : ""}
            onChange={(e) => {
              setBoard(e.target.value);
              setRuns(null);
            }}
          >
            {!preset && <option value="">{t("your board", "你的棋盘")}</option>}
            {LC_BOARDS.map((b) => (
              <option key={b.board} value={b.board}>
                {tb(b)}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="border border-line px-2 py-1 hover:border-accent" onClick={() => setBoard(GOAL8)}>
          {t("Goal board", "目标棋盘")}
        </button>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-1">
          <div className="grid w-fit grid-cols-3 gap-px border border-line bg-line font-mono text-base">
            {board.split("").map((v, i) => {
              const tile = Number(v);
              const can = v !== "0" && slides.some((nb) => nb[blank] === v);
              return (
                <button
                  key={i}
                  type="button"
                  disabled={!can}
                  onClick={() => slide(i)}
                  aria-label={v === "0" ? t("blank", "空格") : t(`tile ${v}${can ? ", slide into the blank" : ""}`, `棋子 ${v}${can ? "，滑入空格" : ""}`)}
                  className={`flex h-12 w-12 items-center justify-center ${v === "0" ? "bg-bg" : "bg-surface"} ${removed.has(tile) ? "text-warn ring-1 ring-inset ring-[var(--current)]" : inConflict.has(tile) ? "text-accent" : ""} ${can ? "cursor-pointer hover:bg-[var(--accent)]/10" : ""}`}
                >
                  {v === "0" ? "" : v}
                </button>
              );
            })}
          </div>
          <p className="text-[12px] text-muted">{t("Click a tile next to the blank to slide it. Amber tiles must leave their goal line; green tiles are in a conflict but can stay.", "点击空格旁的棋子把它滑过去。琥珀色棋子必须离开它的目标行或列；绿色棋子处在冲突中但可以留下。")}</p>
        </div>
        <div className="min-w-0 space-y-2">
          <table className="font-mono text-xs">
            <tbody>
              <tr>
                <td className="pr-3 text-muted">{t("Manhattan distance", "曼哈顿距离")}</td>
                <td>{m}</td>
              </tr>
              {lines
                .filter((l) => l.pairs.length)
                .map((l) => (
                  <tr key={`${l.kind}${l.index}`} className="border-t border-line">
                    <td className="pr-3 text-muted">
                      {lineName(l)}: {l.tiles.join(" ")}
                    </td>
                    <td>{t(`${l.pairs.length} pair${l.pairs.length > 1 ? "s" : ""} in the wrong order, ${l.removed.length} tile${l.removed.length > 1 ? "s" : ""} must leave (${l.removed.join(", ")}): +${2 * l.removed.length}`, `${l.pairs.length} 对顺序错误，${l.removed.length} 个棋子必须离开（${l.removed.join("、")}）：+${2 * l.removed.length}`)}</td>
                  </tr>
                ))}
              <tr className="border-t border-line">
                <td className="pr-3 text-muted">{t("linear conflict", "线性冲突")}</td>
                <td>{lc}</td>
              </tr>
              <tr className="border-t border-line">
                <td className="pr-3 text-muted">{t("2 per pair instead", "改为每对加 2")}</td>
                <td className={pw > exact ? "text-err" : ""}>
                  {pw}
                  {pw > exact ? t(" (more than the true distance)", "（超过真实距离）") : ""}
                </td>
              </tr>
              <tr className="border-t border-line">
                <td className="pr-3 text-muted">{t("true distance (A* with linear conflict)", "真实距离（用线性冲突的 A*）")}</td>
                <td>{exact}</td>
              </tr>
            </tbody>
          </table>
          <button
            type="button"
            className="border border-line px-2 py-1 text-xs hover:border-accent"
            onClick={() => setRuns(Object.fromEntries(LC_HEURISTICS.map((k) => [k, astarLc(board, k).expanded])) as Record<LcHeuristic, number>)}
          >
            {t("Run A* with each heuristic", "用每种启发式运行 A*")}
          </button>
          {runs && (
            <table className="font-mono text-xs" data-lc-runs={LC_HEURISTICS.map((k) => runs[k]).join("|")}>
              <tbody>
                {LC_HEURISTICS.map((k) => (
                  <tr key={k} className="border-t border-line">
                    <td className="pr-3 text-muted">{tb(LC_NAMES[k])}</td>
                    <td>{t(`${fmt(runs[k])} expanded`, `展开 ${fmt(runs[k])} 个`)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

/** Expansions by depth, and every heuristic checked on every board. */
export function ConflictTable() {
  const { t, tb } = useT();
  const d24 = LC_RECORDED[LC_RECORDED.length - 1];
  return (
    <div className="space-y-3" data-lc-table={LC_RECORDED.map((r) => `${r[0]}:${r.slice(1, 5).join("/")}`).join(" ")}>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("optimal depth", "最优深度")}</th>
              {LC_HEURISTICS.map((k) => (
                <th key={k} className="min-w-24 pr-3 font-normal">
                  {tb(LC_NAMES[k])}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {LC_RECORDED.map((r) => (
              <tr key={r[0]} className="border-t border-line">
                <td className="pr-3">{r[0]}</td>
                {[r[1], r[2], r[3], r[4]].map((x, i) => (
                  <td key={i} className="pr-3">
                    {fmt(x)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">{t("mean nodes expanded by A* over ten boards per depth (the first ten scrambles with that optimal depth); every run but the pairwise one is optimal, and on these boards the pairwise one was too", "每个深度十个棋盘（最优深度为该值的前十个打乱棋盘）上 A* 平均展开的节点数；除按对计数外每次运行都是最优的，而在这些棋盘上按对计数的也恰好最优")}</p>
      <div className="overflow-x-auto" data-lc-stats={LC_STATS.map((r) => `${r[0]}:${r[1]}/${r[2]}/${r[3]}/${r[4]}`).join(" ")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="min-w-36 pr-3 font-normal">{t("heuristic", "启发式")}</th>
              <th className="pr-3 font-normal">{t("boards overestimated", "被高估的棋盘")}</th>
              <th className="pr-3 font-normal">{t("moves where h drops by more than 1", "h 下降超过 1 的移动")}</th>
              <th className="pr-3 font-normal">{t("mean h / h*", "平均 h / h*")}</th>
              <th className="font-normal">{t("boards with h = h*", "h = h* 的棋盘")}</th>
            </tr>
          </thead>
          <tbody>
            {LC_STATS.map((r) => (
              <tr key={r[0]} className={`border-t border-line ${r[1] > 0 ? "text-err" : ""}`}>
                <td className="pr-3">{tb(LC_NAMES[r[0]])}</td>
                <td className="pr-3">{r[1]}</td>
                <td className="pr-3">{fmt(r[2])}</td>
                <td className="pr-3">{r[3].toFixed(3)}</td>
                <td>{fmt(r[4])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">{t("all 181,440 solvable boards, with true distances h* from a breadth-first search backwards from the goal", "全部 181,440 个可解棋盘，真实距离 h* 来自从目标出发的反向广度优先搜索")}</p>
      <p className="text-sm">
        {t(
          `Linear conflict is never below Manhattan distance and, checked on every board, never above the true distance and never dropping by more than 1 per move: it is admissible, consistent and dominates Manhattan, and A* with it expanded about half as many nodes at depth 24 (${fmt(d24[3])} against ${fmt(d24[2])}). Its mean value rises only from 0.642 to 0.692 of the true distance, yet that was enough to halve the search on these boards. Counting 2 for every conflicting pair looks slightly stronger still, but it overestimates 7 boards and breaks consistency on 1,800 moves; it happened to return optimal paths on these 50 boards, which is luck, not a guarantee.`,
          `线性冲突从不低于曼哈顿距离，并且逐个棋盘检查后，它从不超过真实距离，每步下降也从不超过 1：它是可采纳的、一致的，并且支配曼哈顿距离；在深度 24 时用它的 A* 展开的节点大约只有一半（${fmt(d24[3])} 对 ${fmt(d24[2])}）。它的平均值只从真实距离的 0.642 升到 0.692，却足以让这些棋盘上的搜索减半。每对冲突都加 2 看起来还要强一点，但它高估了 7 个棋盘，并在 1,800 次移动上破坏了一致性；它在这 50 个棋盘上恰好返回了最优路径，这是运气，不是保证。`,
        )}
      </p>
    </div>
  );
}

/** The linear-conflict heuristic. */
export function LinearConflictLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const top = lineConflicts("321465780").find((l) => l.kind === "row" && l.index === 0)!;
  const added = 2 * top.removed.length;
  return (
    <div className="space-y-3 border-t border-line pt-4" data-lc-lab>
      <h3 className="font-medium">{t("A stronger admissible heuristic: linear conflict", "更强的可采纳启发式：线性冲突（linear conflict）")}</h3>
      <p className="text-sm">
        {t(
          "Manhattan distance lets every tile walk home as if the others were not there. When two tiles are both in their goal row but in the wrong order, that is impossible: they cannot pass through each other, so one must step out of the row and back, two moves Manhattan distance never counts. For each row and column, the tiles that must leave are those outside a longest subsequence already in goal order; linear conflict adds 2 for each. The same holds for columns, and the extra moves in rows are vertical while those in columns are horizontal, so they never double count Manhattan's moves.",
          "曼哈顿距离让每个棋子都好像其他棋子不存在一样走回家。当两个棋子都在目标行中但顺序相反时，这是不可能的：它们无法互相穿过，所以其中一个必须离开这一行再回来，这两步曼哈顿距离从未计入。对每一行和每一列，必须离开的棋子是那些不在某个已按目标顺序排列的最长子序列中的棋子；线性冲突为每个这样的棋子加 2。列也一样，而行中多出的移动是竖直的，列中多出的移动是水平的，所以它们从不与曼哈顿距离的移动重复计算。",
        )}
      </p>
      <ConflictExplorer />
      <Predict
        question={{
          en: "The top row holds 3 2 1: all three tiles are in their goal row, in reverse order. Their Manhattan distance is 2 + 0 + 2 = 4. How much does linear conflict add for this row?",
          zh: "顶行是 3 2 1：三个棋子都在目标行中，但顺序完全相反。它们的曼哈顿距离是 2 + 0 + 2 = 4。线性冲突为这一行加多少？",
        }}
        options={[
          { en: "2", zh: "2" },
          { en: "4", zh: "4" },
          { en: "6: three pairs are in the wrong order", zh: "6：有三对顺序错误" },
        ]}
        answer={added === 2 ? 0 : added === 4 ? 1 : 2}
        explanation={{
          en: `${added}. Three pairs are out of order, but the longest subsequence already in goal order has one tile, so two tiles (${top.removed.join(" and ")}) must leave the row: 2 × 2 = 4. Adding 2 per pair would give 6, and that variant overestimates some boards: it is not admissible.`,
          zh: `${added}。有三对顺序错误，但已按目标顺序排列的最长子序列只有一个棋子，所以有两个棋子（${top.removed.join(" 和 ")}）必须离开这一行：2 × 2 = 4。每对加 2 会得到 6，这种变体会高估一些棋盘：它不可采纳。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <ConflictTable />}
    </div>
  );
}
