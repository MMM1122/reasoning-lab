"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { astar8, effectiveBranching, manhattan, misplaced, PUZZLE8_DEPTHS, PUZZLE8_HEURISTICS, type Board, type Puzzle8Heuristic } from "@/lib/algorithms/puzzle8";

/** The puzzles behind the table: the first ten scrambles with each optimal depth (puzzleSet(), rerun in the unit tests). */
export const PUZZLE8_SET: Record<number, Board[]> = {"4":["130426758","012453786","123506478","013425786","123468750","152403786","023156478","123746058","123485760","013426758"],"8":["430216758","240153786","513426078","412703856","243185760","053216478","413256780","136452780","013825476","135406728"],"12":["345106728","041752863","542108763","073216548","135872460","420813576","015742863","520136478","235406178","152806437"],"16":["425871063","560182473","230158746","256138074","318204765","126403785","413705268","412305876","452701836","316425780"],"20":["630482715","368701254","145703682","251403687","145306782","273561084","560183427","163472058","167832540","738102546"]};
/** Mean nodes generated over those ten puzzles per depth (puzzleTable(), rerun in the unit tests). */
export const PUZZLE8_RECORDED: { depth: number; none: number; misplaced: number; manhattan: number }[] = [
  { depth: 4, none: 43.3, misplaced: 9.8, manhattan: 9.6 },
  { depth: 8, none: 373.4, misplaced: 28.4, manhattan: 20.6 },
  { depth: 12, none: 2639.6, misplaced: 116.4, manhattan: 33.1 },
  { depth: 16, none: 15856.4, misplaced: 755.4, manhattan: 208.3 },
  { depth: 20, none: 67346.8, misplaced: 4252.9, manhattan: 560.2 },
];

const fmtN = (x: number) => (x >= 100 ? Math.round(x).toLocaleString("en-US") : x.toFixed(1));

export function heuristicName(k: Puzzle8Heuristic, t: (en: string, zh: string) => string) {
  return k === "none" ? t("uniform-cost (h = 0)", "一致代价（h = 0）") : k === "misplaced" ? t("A*, misplaced tiles", "A*，错位棋子数") : t("A*, Manhattan distance", "A*，曼哈顿距离");
}

/** A* on the 8-puzzle with two heuristics, one dominating the other, against uniform-cost search. */
export function EightPuzzle() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="space-y-3 border-t border-line pt-4" data-puzzle8>
      <h3 className="font-medium">{t("Better heuristics on the 8-puzzle: dominance and the effective branching factor", "8 数码上更好的启发式：支配与有效分支因子")}</h3>
      <p className="text-sm">
        {t(
          "Slide tiles into the blank until the board reads 1 to 8 with the blank last; every slide costs 1. Two admissible heuristics: h₁ counts the misplaced tiles, h₂ sums each tile's Manhattan distance to its goal cell. A misplaced tile is at least one move from home, so h₂(n) ≥ h₁(n) for every board: h₂ dominates h₁. Both are consistent, so A* with either finds an optimal solution, and A* with the dominating heuristic never needs to expand a node the other would skip (ties aside). The effective branching factor b* summarises the effort: the branching factor a uniform tree of the solution depth d would need to hold the N nodes generated, N + 1 = 1 + b* + (b*)² + … + (b*)ᵈ. A b* near 1 means the search goes almost straight to the goal.",
          "把棋子滑入空格，直到棋盘按 1 到 8 排列、空格在最后；每次滑动代价为 1。两个可采纳的启发式：h₁ 数错位的棋子，h₂ 把每个棋子到其目标格的曼哈顿距离加起来。错位的棋子离目标至少一步，所以对每个棋盘都有 h₂(n) ≥ h₁(n)：h₂ 支配（dominate）h₁。两者都是一致的，所以用哪个 A* 都能找到最优解，而用支配性启发式的 A* 不会需要展开另一个会跳过的节点（平局除外）。有效分支因子（effective branching factor）b* 概括了工作量：深度为解深度 d 的均匀树要容纳生成的 N 个节点所需的分支因子，N + 1 = 1 + b* + (b*)² + … + (b*)ᵈ。b* 接近 1 表示搜索几乎直奔目标。",
        )}
      </p>
      <Predict
        question={{
          en: "On ten puzzles whose optimal solution is 20 slides, A* with misplaced tiles generates about 4,250 nodes on average. About how many does A* with Manhattan distance generate?",
          zh: "在十个最优解为 20 步的谜题上，用错位棋子数的 A* 平均生成约 4,250 个节点。用曼哈顿距离的 A* 大约生成多少个？",
        }}
        options={[
          { en: "About the same: both are admissible", zh: "差不多：两者都是可采纳的" },
          { en: "About 560, several times fewer", zh: "约 560，少好几倍" },
          { en: "More: a larger h makes A* work harder", zh: "更多：h 越大 A* 越费力" },
        ]}
        answer={1}
        explanation={{
          en: "About 560 (560.2 against 4,252.9, and 67,347 for uniform-cost search). Admissibility guarantees an optimal answer, not how much work it takes; a larger admissible h ranks the frontier more accurately, so fewer nodes have f below the optimal cost. The gap widens with depth: at 4 slides the two heuristics generate almost the same, 9.6 against 9.8.",
          zh: "约 560（560.2 对 4,252.9，一致代价搜索为 67,347）。可采纳性保证答案最优，但不保证工作量；更大的可采纳 h 对边界的排序更准确，所以 f 低于最优代价的节点更少。差距随深度扩大：在 4 步时两个启发式生成的节点几乎一样，9.6 对 9.8。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && (
        <>
          <PuzzleTable />
          <PuzzleRun />
        </>
      )}
    </div>
  );
}

/** The recorded means and their effective branching factors. */
export function PuzzleTable() {
  const { t } = useT();
  return (
    <div className="space-y-1">
      <p id="puzzle8-table-cap" className="text-sm">
        {t("Mean nodes generated over ten puzzles at each optimal depth d, with the effective branching factor b* in brackets.", "每个最优深度 d 上十个谜题的平均生成节点数，括号中为有效分支因子 b*。")}
      </p>
      <div className="overflow-x-auto">
        <table className="min-w-max font-mono text-[11.5px]" aria-describedby="puzzle8-table-cap" data-puzzle8-table={PUZZLE8_RECORDED.map((r) => `${r.depth}:` + PUZZLE8_HEURISTICS.map((k) => effectiveBranching(r[k], r.depth).toFixed(2)).join("|")).join(";")}>
          <thead className="whitespace-nowrap text-left text-muted">
            <tr>
              <th className="pr-4 font-normal">d</th>
              {PUZZLE8_HEURISTICS.map((k) => (
                <th key={k} className="pr-4 text-right font-normal">
                  {heuristicName(k, t)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PUZZLE8_RECORDED.map((r) => (
              <tr key={r.depth} className="border-t border-line">
                <td className="pr-4">{r.depth}</td>
                {PUZZLE8_HEURISTICS.map((k) => (
                  <td key={k} className={`whitespace-nowrap pr-4 text-right ${k === "manhattan" ? "text-solution" : ""}`}>
                    {fmtN(r[k])} ({effectiveBranching(r[k], r.depth).toFixed(2)})
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** One puzzle from the set, solved live by all three searches. */
export function PuzzleRun() {
  const { t } = useT();
  const [depth, setDepth] = useState<number>(12);
  const [index, setIndex] = useState(0);
  const board = PUZZLE8_SET[depth][index];
  const runs = useMemo(() => PUZZLE8_HEURISTICS.map((k) => ({ k, ...astar8(board, k) })), [board]);
  return (
    <div className="space-y-2" data-puzzle8-run={`${board}|` + runs.map((r) => `${r.cost}:${r.generated}`).join(",")}>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-0.5 font-mono text-xs text-muted">
          {t("Optimal depth", "最优深度")}
          <select className={selectClass} value={depth} onChange={(e) => setDepth(Number(e.target.value))}>
            {PUZZLE8_DEPTHS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-0.5 font-mono text-xs text-muted">
          {t("Puzzle", "谜题")}
          <select className={selectClass} value={index} onChange={(e) => setIndex(Number(e.target.value))}>
            {PUZZLE8_SET[depth].map((_, i) => (
              <option key={i} value={i}>
                {i + 1}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-start gap-4">
        <BoardView board={board} />
        <div className="space-y-1 font-mono text-xs">
          <p>
            h₁ = {misplaced(board)} · h₂ = {manhattan(board)} · {t("optimal", "最优")} = {runs[0].cost}
          </p>
          <table className="font-mono text-[11.5px]">
            <thead className="text-left text-muted">
              <tr>
                <th className="pr-4 font-normal" />
                <th className="pr-4 text-right font-normal">{t("generated", "生成")}</th>
                <th className="pr-4 text-right font-normal">{t("expanded", "展开")}</th>
                <th className="text-right font-normal">b*</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.k} className="border-t border-line">
                  <td className="whitespace-nowrap pr-4">{heuristicName(r.k, t)}</td>
                  <td className="pr-4 text-right">{r.generated.toLocaleString("en-US")}</td>
                  <td className="pr-4 text-right">{r.expanded.toLocaleString("en-US")}</td>
                  <td className="text-right">{effectiveBranching(r.generated, r.cost).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function BoardView({ board }: { board: Board }) {
  const { t } = useT();
  return (
    <div className="grid grid-cols-3 gap-px border border-line bg-line font-mono text-sm" role="img" aria-label={t(`Board: ${board.split("").map((v) => (v === "0" ? "blank" : v)).join(" ")}`, `棋盘：${board.split("").map((v) => (v === "0" ? "空" : v)).join(" ")}`)}>
      {board.split("").map((v, i) => (
        <div key={i} className={`flex h-9 w-9 items-center justify-center ${v === "0" ? "bg-bg" : "bg-surface"}`}>
          {v === "0" ? "" : v}
        </div>
      ))}
    </div>
  );
}
