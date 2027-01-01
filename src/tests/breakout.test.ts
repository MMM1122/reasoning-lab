import { describe, expect, it } from "vitest";
import { breakoutInstance, breakoutRows, breakoutSeed, colouringCsp, localCsp, plantedColouring, queensCsp, tenureSweep, violatedList, LOCAL_KINDS } from "@/lib/algorithms/breakout";
import { BREAKOUT_RECORDED, TENURE_RECORDED } from "@/labs/constraints/BreakoutLab";

describe("the breakout method", () => {
  it("instances: n-queens pairs and planted colourings that their hidden colouring satisfies", () => {
    const q = queensCsp(4);
    expect(q.pairs.length).toBe(6);
    expect(violatedList(q, [1, 3, 0, 2])).toEqual([]);
    expect(violatedList(q, [0, 1, 2, 3]).length).toBe(6);
    for (const n of [30, 60, 100]) {
      const g = plantedColouring(n, 3, Math.round(2.3 * n), 50000 + 1000 * n);
      expect(g.pairs.length).toBe(Math.round(2.3 * n));
      expect(violatedList(g, g.hidden)).toEqual([]);
      expect(new Set(g.pairs.map(([i, j]) => `${i},${j}`)).size).toBe(g.pairs.length);
    }
  });

  it("the question's graph: a raise on A–B, a move of A, a raise on A–C", () => {
    const r = localCsp(colouringCsp("q", 5, 3, [[0, 1], [0, 2], [0, 4], [1, 2], [1, 3], [2, 3]]), "breakout", 1, 30, [2, 2, 0, 1, 1]);
    expect(r.steps.slice(0, 3).map((x) => x.raised ?? [x.move!.v, x.move!.from, x.move!.to])).toEqual([[0], [0, 2, 0], [1]]);
    expect(r.weights[3]).toEqual([2, 2, 1, 1, 1, 1]);
    expect(r.solvedAt).toBe(5);
  });

  it("costs are kept right, breakout raises only at local minima, and every method's solved runs violate nothing", () => {
    for (const kind of LOCAL_KINDS)
      for (const s of [0, 1, 2]) {
        const csp = breakoutInstance("colour30", s);
        const r = localCsp(csp, kind, breakoutSeed(s), 300);
        r.steps.forEach((x, i) => {
          const a = r.assignments[i + 1];
          const w = r.weights[i + 1];
          const v = violatedList(csp, a);
          expect(x.violated).toBe(v.length);
          expect(x.cost).toBe(v.reduce((t, c) => t + (kind === "breakout" ? w[c] : 1), 0));
          if (x.raised) {
            // no single change lowered the weighted cost before the raise
            const b = r.assignments[i];
            const wb = r.weights[i];
            const cost = (y: number[]) => violatedList(csp, y).reduce((t, c) => t + wb[c], 0);
            const c0 = cost(b);
            for (let u = 0; u < csp.n; u++) for (let val = 0; val < 3; val++) if (val !== b[u]) expect(cost(b.map((z, k) => (k === u ? val : z)))).toBeGreaterThanOrEqual(c0);
          }
        });
        if (r.solvedAt !== null) expect(violatedList(csp, r.assignments[r.solvedAt])).toEqual([]);
        if (kind !== "breakout") expect(r.weights.every((w) => w.every((x) => x === 1))).toBe(true);
      }
  }, 120000);

  it("the recorded comparison and tenure sweep", () => {
    expect(breakoutRows()).toEqual(BREAKOUT_RECORDED);
    expect(tenureSweep()).toEqual(TENURE_RECORDED);
  }, 300000);
});
