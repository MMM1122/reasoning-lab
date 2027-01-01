import { describe, expect, it } from "vitest";
import { violatedList, type BinaryCsp } from "@/lib/algorithms/breakout";
import { dfsSearch, ldsInstance, ldsRows, ldsSearch, ldsSeed, runMethod, LDS_METHODS } from "@/lib/algorithms/lds";
import { LDS_RECORDED } from "@/labs/constraints/LdsLab";

/** a depth-3 binary tree whose every leaf is a dead end (the fourth variable loses value 0 at the root and value 1 at depth 2) */
const tree: BinaryCsp = { name: "tree", n: 4, size: 2, pairs: [[0, 3], [2, 3]], violated: (c, _a, b) => (c === 0 ? b === 0 : b === 1) };

describe("limited discrepancy search", () => {
  it("iterations on a dead-end binary tree: 1, 4, 7 and 8 leaves, the discrepancy moving from the root downwards", () => {
    const r = ldsSearch(tree, 1, 1000, [0, 1, 2, 3], 3, true);
    expect(r.trace!.map((x) => x.length)).toEqual([1, 4, 7, 8]);
    expect(r.perIteration.map((x) => x.leaves)).toEqual([1, 4, 7, 8]);
    expect(r.solution).toBeNull();
    // the last iteration covers the whole tree, as depth-first search does once
    expect(dfsSearch(tree, 1, 1000, [0, 1, 2, 3]).leaves).toBe(8);
    expect(r.perIteration[3].nodes).toBe(dfsSearch(tree, 1, 1000, [0, 1, 2, 3]).nodes);
  });

  it("every solution returned is valid, and both searches agree on solvability when they finish", () => {
    for (const problem of ["queens12", "colour30", "colour60"])
      for (let s = 0; s < 6; s++) {
        const { csp } = ldsInstance(problem, s);
        for (const m of LDS_METHODS) {
          const r = runMethod(m, problem, s);
          expect(r.solution).not.toBeNull();
          expect(violatedList(csp, r.solution!)).toEqual([]);
        }
      }
    // 3-queens has no solution: both searches exhaust the tree
    const q3 = ldsInstance("queens3", 0);
    expect(dfsSearch(q3.csp, ldsSeed(0), 10000, q3.order).solution).toBeNull();
    expect(ldsSearch(q3.csp, ldsSeed(0), 10000, q3.order).solution).toBeNull();
  }, 120000);

  it("iteration 0 follows the heuristic alone, and counting by rank never allows more paths per iteration than counting one each", () => {
    for (let s = 0; s < 5; s++) {
      const { csp, order } = ldsInstance("queens12", s);
      const one = ldsSearch(csp, ldsSeed(s), 20000, order);
      const rank = ldsSearch(csp, ldsSeed(s), 20000, order, undefined, false, "rank");
      expect(one.perIteration[0].nodes).toBeLessThanOrEqual(12);
      expect(one.perIteration[0]).toEqual(rank.perIteration[0]);
      if (one.perIteration.length > 1 && rank.perIteration.length > 1) expect(rank.perIteration[1].nodes).toBeLessThanOrEqual(one.perIteration[1].nodes);
    }
  }, 60000);

  it("the recorded comparison", () => {
    expect(ldsRows()).toEqual(LDS_RECORDED);
  }, 300000);
});
