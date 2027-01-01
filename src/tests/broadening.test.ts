import { describe, expect, it } from "vitest";
import { violatedList, queensCsp, type BinaryCsp } from "@/lib/algorithms/breakout";
import { ibRows, ibSearch } from "@/lib/algorithms/broadening";
import { dfsSearch, ldsInstance, ldsSeed } from "@/lib/algorithms/lds";
import { IB_RECORDED } from "@/labs/constraints/IbLab";

/** 4 variables with 3 values and no solution: every assignment of the third variable empties the fourth's domain */
const tree: BinaryCsp = { name: "tree", n: 4, size: 3, pairs: [[0, 3], [2, 3]], violated: (c, _a, b) => (c === 0 ? b !== 2 : b === 2) };

describe("iterative broadening", () => {
  it("passes on a dead-end tree reach b³ leaves, and the last pass is the whole depth-first search", () => {
    const r = ibSearch(tree, 1, 1e6, [0, 1, 2, 3], 1);
    expect(r.passes.map((p) => p.leaves)).toEqual([1, 8, 27]);
    expect(r.passes.map((p) => p.cut)).toEqual([true, true, false]);
    expect(r.solution).toBeNull();
    expect(r.exhausted).toBe(false);
    const d = dfsSearch(tree, 1, 1e6, [0, 1, 2, 3]);
    expect(r.passes[2].nodes).toBe(d.nodes);
    expect(r.passes[2].leaves).toBe(d.leaves);
  });

  it("returns valid solutions, refutes 3-queens, and agrees with depth-first search once the breadth covers every value", () => {
    for (const problem of ["queens12", "colour30", "colour60"])
      for (let s = 0; s < 5; s++) {
        const { csp, order } = ldsInstance(problem, s);
        const r = ibSearch(csp, ldsSeed(s), 20000, order);
        expect(r.solution).not.toBeNull();
        expect(violatedList(csp, r.solution!)).toEqual([]);
        expect(r.passes.map((p) => p.breadth)).toEqual(Array.from({ length: r.passes.length }, (_, k) => k + 2));
        // a pass as wide as the domains is plain depth-first search, node for node
        const full = ibSearch(csp, ldsSeed(s), 20000, order, csp.size);
        const d = dfsSearch(csp, ldsSeed(s), 20000, order);
        expect([full.nodes, full.solution]).toEqual([d.nodes, d.solution]);
      }
    const q3 = ibSearch(queensCsp(3), 1, 1e6);
    expect(q3.solution).toBeNull();
    expect(q3.exhausted).toBe(false);
    expect(q3.passes[q3.passes.length - 1].cut).toBe(false);
  });

  it("the budget stops a pass, and cut counts match the cut flag", () => {
    const { csp, order } = ldsInstance("colour100", 3);
    const r = ibSearch(csp, ldsSeed(3), 500, order);
    expect(r.exhausted).toBe(true);
    expect(r.nodes).toBe(500);
    for (const p of r.passes) expect(p.cut).toBe(p.cutNodes > 0);
  });

  it("recorded table matches a recomputation: almost every solution in the breadth-2 pass, little cut on colouring", () => {
    const rows = ibRows();
    expect(rows).toEqual(IB_RECORDED);
    const q20 = rows.find((r) => r.problem === "queens20")!;
    expect(q20.breadth2).toBe(30);
    expect(q20.methods.find((m) => m.method === "ib")!.within[0]).toBe(16);
    for (const p of ["colour30", "colour60", "colour100"]) expect(rows.find((r) => r.problem === p)!.cutShare).toBeLessThan(0.07);
    expect(q20.cutShare).toBeGreaterThan(0.3);
  }, 300000);
});
