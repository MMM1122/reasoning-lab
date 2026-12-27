import { describe, expect, it } from "vitest";
import { manhattan, puzzleSet, GOAL8 } from "@/lib/algorithms/puzzle8";
import { astarLc, exactDistances, heuristicStats, lcTable, lineConflicts, linearConflict, pairwiseConflict, LC_DEPTHS, LC_HEURISTICS } from "@/lib/algorithms/linearConflict";
import { LC_BOARDS, LC_RECORDED, LC_STATS } from "@/labs/search/LinearConflictLab";

describe("the linear-conflict heuristic", () => {
  it("counts conflicts by hand", () => {
    expect(linearConflict(GOAL8)).toBe(0);
    // top row 3 2 1: three pairs, two tiles must leave
    const top = lineConflicts("321465780").find((l) => l.kind === "row" && l.index === 0)!;
    expect(top.tiles).toEqual([3, 2, 1]);
    expect(top.pairs.length).toBe(3);
    expect(top.removed.length).toBe(2);
    // 1 3 2 / 4 6 5: Manhattan 4, one tile out of each of two rows
    expect(manhattan("132465780")).toBe(4);
    expect(linearConflict("132465780")).toBe(8);
    expect(pairwiseConflict("087654321")).toBe(32);
    expect(linearConflict("087654321")).toBe(28);
  });

  it("is admissible, consistent and never below Manhattan on all 181,440 boards; pair counting is neither", () => {
    const d = exactDistances();
    expect(d.size).toBe(181440);
    for (const [s] of d) expect(linearConflict(s) >= manhattan(s) && pairwiseConflict(s) >= linearConflict(s)).toBe(true);
    const rows = LC_HEURISTICS.map((k) => {
      const st = heuristicStats(k);
      return [k, st.overestimates, st.inconsistent, Number(st.meanRatio.toFixed(4)), st.exact];
    });
    expect(rows).toEqual(LC_STATS);
  }, 120000);

  it("A* returns optimal paths with the admissible heuristics, and the preset boards' distances are right", () => {
    const d = exactDistances();
    for (const { board } of LC_BOARDS) for (const k of ["misplaced", "manhattan", "linear"] as const) expect(astarLc(board, k).cost).toBe(d.get(board));
  }, 60000);

  it("the recorded expansions are recomputed", () => {
    const rows = lcTable(puzzleSet(LC_DEPTHS, 10)).map((r) => [r.depth, r.expanded.misplaced, r.expanded.manhattan, r.expanded.linear, r.expanded.pairwise, r.pairwiseLonger]);
    expect(rows).toEqual(LC_RECORDED);
  }, 120000);
});
