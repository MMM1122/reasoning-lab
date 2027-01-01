import { describe, expect, it } from "vitest";
import { colouringCsp, queensCsp, violatedList } from "@/lib/algorithms/breakout";
import { abt, abtInstance, abtRows, abtStart, solvable, type Pairs } from "@/lib/algorithms/abt";
import { ABT_RECORDED } from "@/labs/constraints/AbtLab";

describe("asynchronous backtracking", () => {
  it("the question's run: C's nogood to B, a link request to A, then quiet", () => {
    const r = abt(colouringCsp("q", 3, 2, [[0, 2], [1, 2]]), [0, 1, 0], "view", 50);
    expect(r.cycles.map((c) => c.sent.map((m) => `${m.kind}${m.from}${m.to}`).join(" "))).toEqual(["ok02 ok12", "nogood21", "link10 ok12", "ok01", ""]);
    expect(r.endCycle).toBe(4);
  });

  it("answers correctly: quiescence means a solution and the empty nogood means none (checked by exact search)", () => {
    for (const family of ["planted", "random"] as const)
      for (const n of [10, 15])
        for (let s = 0; s < 12; s++) {
          const csp = abtInstance(family, n, s);
          const ok = solvable(csp);
          for (const kind of ["view", "resolvent"] as const) {
            const r = abt(csp, abtStart(csp, s), kind, 5000);
            expect(r.outcome).toBe(ok ? "solved" : "no solution");
            if (ok) expect(violatedList(csp, r.cycles[r.cycles.length - 1].values)).toEqual([]);
          }
        }
    // K4 with 3 colours and 4-queens with a too-small board: no solution; 5-queens: a solution
    const k4 = colouringCsp("k4", 4, 3, [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]]);
    expect(abt(k4, [0, 0, 0, 0], "resolvent", 1000).outcome).toBe("no solution");
    expect(abt({ ...queensCsp(3), size: 3 }, [0, 0, 0], "view", 1000).outcome).toBe("no solution");
    const q5 = queensCsp(5);
    const r5 = abt(q5, [0, 0, 0, 0, 0], "resolvent", 1000);
    expect(r5.outcome).toBe("solved");
    expect(violatedList(q5, r5.cycles[r5.cycles.length - 1].values)).toEqual([]);
  }, 120000);

  it("nogoods go to the lowest-priority agent they name, only from lower-priority senders, and every stored nogood is sound", () => {
    for (const s of [0, 1, 2]) {
      const csp = abtInstance("random", 10, s);
      for (const kind of ["view", "resolvent"] as const) {
        const r = abt(csp, abtStart(csp, s), kind, 5000);
        for (const m of r.cycles.flatMap((c) => c.sent)) {
          if (m.kind === "nogood") {
            const g = m.nogood!;
            expect(m.to).toBe(g[g.length - 1][0]);
            expect(g.every(([a]) => a < m.from)).toBe(true);
          }
          if (m.kind === "ok") expect(m.to).toBeGreaterThan(m.from);
        }
        // sound: no solution of the problem contains a stored nogood (vacuous when none exists, so test a solvable graph too)
        const sound = (g: Pairs, sol: number[]) => !g.every(([a, v]) => sol[a] === v);
        const plantedCsp = abtInstance("planted", 10, s);
        const rp = abt(plantedCsp, abtStart(plantedCsp, s), kind, 5000);
        const all: number[][] = [];
        const a = Array(10).fill(0);
        const go = (i: number) => {
          if (i === 10) {
            if (violatedList(plantedCsp, a).length === 0) all.push(a.slice());
            return;
          }
          for (let d = 0; d < 3; d++) {
            a[i] = d;
            go(i + 1);
          }
        };
        go(0);
        expect(all.length).toBeGreaterThan(0);
        for (const gs of rp.nogoods) for (const g of gs) for (const sol of all) expect(sound(g, sol)).toBe(true);
      }
    }
  }, 120000);

  it("the recorded comparison", () => {
    expect(abtRows()).toEqual(ABT_RECORDED);
  }, 300000);
});
