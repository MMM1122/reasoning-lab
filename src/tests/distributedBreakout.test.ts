import { describe, expect, it } from "vitest";
import { breakoutInstance, breakoutSeed, colouringCsp, localCsp, violatedList } from "@/lib/algorithms/breakout";
import { dbRows, dbStart, distributedBreakout } from "@/lib/algorithms/distributedBreakout";
import { DB_RECORDED } from "@/labs/constraints/DistributedBreakoutLab";

describe("distributed breakout", () => {
  it("the question's graph: A and D change in round 1, the graph is solved in round 2", () => {
    const csp = colouringCsp("q", 6, 3, [[0, 1], [0, 2], [1, 2], [1, 3], [2, 4], [3, 4], [3, 5], [4, 5]]);
    const r = distributedBreakout(csp, 30, [1, 2, 1, 0, 0, 0]);
    expect(r.rounds[0].moves.map((m) => m.v)).toEqual([0, 3]);
    expect(violatedList(csp, r.assignments[1])).toEqual([7]);
    expect(r.solvedAt).toBe(2);
  });

  it("neighbours never change together, movers beat their neighbours, and raisers sit in quasi-local minima", () => {
    for (const p of ["colour30", "colour60"])
      for (const s of [0, 1, 2, 3]) {
        const csp = breakoutInstance(p, s);
        const r = distributedBreakout(csp, 300, dbStart(csp, s));
        const nb: number[][] = Array.from({ length: csp.n }, () => []);
        csp.pairs.forEach(([i, j]) => {
          nb[i].push(j);
          nb[j].push(i);
        });
        r.rounds.forEach((x, k) => {
          const imp = r.improves[k];
          const movers = new Set(x.moves.map((m) => m.v));
          for (const m of x.moves) {
            expect(m.improve).toBe(imp[m.v]);
            expect(m.improve).toBeGreaterThan(0);
            for (const u of nb[m.v]) {
              expect(movers.has(u)).toBe(false);
              expect(imp[m.v] > imp[u] || (imp[m.v] === imp[u] && m.v < u)).toBe(true);
            }
          }
          for (const v of x.raisers) {
            expect(imp[v]).toBe(0);
            expect(nb[v].every((u) => imp[u] === 0)).toBe(true);
          }
          // weight copies go up by exactly the raisers' violated constraints
          const before = r.weights[k];
          const after = r.weights[k + 1];
          let raisedCopies = 0;
          for (const v of x.raisers) raisedCopies += csp.pairs.filter(([i, j], c) => (i === v || j === v) && violatedList(csp, r.assignments[k]).includes(c)).length;
          expect(after.reduce((a, b) => a + b, 0) - before.reduce((a, b) => a + b, 0)).toBe(raisedCopies);
          expect(x.violated).toBe(violatedList(csp, r.assignments[k + 1]).length);
        });
        if (r.solvedAt !== null) expect(violatedList(csp, r.assignments[r.solvedAt])).toEqual([]);
      }
  }, 120000);

  it("on n-queens (a complete constraint graph) it repeats centralised breakout step for step", () => {
    for (const p of ["queens8", "queens16"])
      for (let s = 0; s < 30; s++) {
        const csp = breakoutInstance(p, s);
        const c = localCsp(csp, "breakout", breakoutSeed(s), 1000);
        const d = distributedBreakout(csp, 1000, dbStart(csp, s));
        expect(d.assignments).toEqual(c.assignments);
        expect(d.start).toEqual(c.start);
      }
  }, 120000);

  it("the recorded comparison", () => {
    expect(dbRows()).toEqual(DB_RECORDED);
  }, 300000);
});
