import { describe, expect, it } from "vitest";
import { astarPlain, BNB_TREES, bnbRows, dfbnb, graphProblem, idaPlain, randomTree, withoutH, type Problem } from "@/lib/algorithms/dfbnb";
import { BNB_RECORDED } from "@/labs/search/BnbLab";
import { GRAPH_PRESETS } from "@/data/presets/search";
import { trueCostToGoal } from "@/lib/algorithms/search";

/** every root-to-leaf cost by brute force */
function leafCosts(p: Problem): number[] {
  const out: number[] = [];
  const go = (s: string, g: number) => {
    if (p.goal(s)) return void out.push(g);
    for (const k of p.succ(s)) go(k.to, g + k.cost);
  };
  go(p.start, 0);
  return out;
}

describe("depth-first branch and bound", () => {
  it("returns the cheapest leaf on random trees, with and without the heuristic and in both child orders", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const { problem } = randomTree(3, 5, seed);
      const best = Math.min(...leafCosts(problem));
      for (const p of [problem, withoutH(problem)])
        for (const order of ["natural", "cheapest"] as const) {
          const r = dfbnb(p, { order });
          expect(r.cost).toBe(best);
          expect(r.improvements.at(-1)).toBe(best);
        }
      expect(astarPlain(problem).cost).toBe(best);
      expect(idaPlain(problem).cost).toBe(best);
    }
  });
  it("each solution is cheaper than the last, and every pruned path has f at or above the bound of its moment", () => {
    const r = dfbnb(randomTree(2, 6, 7).problem);
    for (let i = 1; i < r.improvements.length; i++) expect(r.improvements[i]).toBeLessThan(r.improvements[i - 1]);
    let bound = Infinity;
    for (const e of r.events) {
      expect(e.bound).toBe(e.kind === "solution" ? e.g : bound);
      if (e.kind === "prune") expect(e.f).toBeGreaterThanOrEqual(bound);
      if (e.kind === "expand") expect(e.f).toBeLessThan(bound);
      if (e.kind === "solution") bound = e.g;
    }
    expect(r.pruned).toBe(r.events.filter((e) => e.kind === "prune").length);
    expect(r.expansions).toBe(r.events.filter((e) => e.kind === "expand").length);
  });
  it("an admissible heuristic prunes earlier but finds the same sequence of solutions in the same order", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { problem } = randomTree(3, 6, 100 + seed);
      const a = dfbnb(problem, { record: false }),
        b = dfbnb(withoutH(problem), { record: false });
      expect(a.improvements).toEqual(b.improvements);
      expect(a.expansions).toBeLessThanOrEqual(b.expansions);
    }
  });
  it("a starting bound at the optimum finds nothing; one just above finds only optimal solutions", () => {
    const { problem } = randomTree(3, 5, 4);
    const best = Math.min(...leafCosts(problem));
    expect(dfbnb(problem, { initialBound: best }).path).toBeNull();
    const r = dfbnb(problem, { initialBound: best + 1 });
    expect(r.improvements).toEqual([best]);
  });
  it("holds at most the path plus the waiting siblings: 1 + d·b nodes", () => {
    for (const [b, d] of [[2, 6], [3, 5], [4, 4]] as const) {
      const r = dfbnb(randomTree(b, d, 3).problem, { record: false });
      expect(r.maxMemory).toBeLessThanOrEqual(1 + d * b);
      expect(idaPlain(randomTree(b, d, 3).problem).maxMemory).toBeLessThanOrEqual(d + 1);
    }
  });
  it("on the search lab's graphs agrees with A*, with h = 0 and with the true remaining cost", () => {
    for (const p of GRAPH_PRESETS) {
      const exact = trueCostToGoal(p.graph, p.goal);
      const prob = graphProblem(p.graph, p.start, p.goal, exact);
      const ucs = astarPlain(withoutH(prob)).cost;
      expect(dfbnb(prob).cost).toBe(ucs);
      expect(dfbnb(withoutH(prob)).cost).toBe(ucs);
      expect(idaPlain(prob).cost).toBe(ucs);
    }
  });
  it("the recorded table matches a fresh run", () => {
    const fresh = BNB_TREES.flatMap(([b, d]) => bnbRows(b, d)).map((r) => [r.label, r.method, r.expansions, r.maxMemory, r.first, r.final, r.improvements, r.optimal, r.of]);
    expect(fresh).toEqual(BNB_RECORDED);
  }, 60000);
});
