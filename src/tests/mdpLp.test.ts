import { describe, expect, it } from "vitest";
import { ACTIONS, presetMDP, qValue, type GridMDP } from "@/lib/algorithms/mdp";
import { lpRow, maxDiff, minimizeStandard, solveMdpLp, viReference, LP_GAMMAS } from "@/lib/algorithms/mdpLp";
import { LP_PRESETS, LP_RECORDED } from "@/labs/mdp/MdpLpLab";

const grids = (): [string, GridMDP][] => LP_PRESETS.flatMap((name) => [presetMDP(name), ...LP_GAMMAS.map((g) => ({ ...presetMDP(name), gamma: g }))].map((m) => [name, m] as [string, GridMDP]));

describe("the two-phase simplex method", () => {
  it("solves a hand-checked LP and returns its shadow prices", () => {
    // min x1 + x2 s.t. x1 + 2x2 = 4, 3x1 + x2 = 6  →  x = (1.6, 1.2), y = (0.4, 0.2)
    const r = minimizeStandard([1, 1], [[1, 2], [3, 1]], [4, 6]);
    expect(r.status).toBe("optimal");
    expect(r.x[0]).toBeCloseTo(1.6, 12);
    expect(r.x[1]).toBeCloseTo(1.2, 12);
    expect(r.value).toBeCloseTo(2.8, 12);
    expect(r.duals[0]).toBeCloseTo(0.4, 12);
    expect(r.duals[1]).toBeCloseTo(0.2, 12);
    // a negative right-hand side is handled by negating the row
    const s = minimizeStandard([2, 1, 0], [[-1, -1, 1]], [-3]);
    expect(s.status).toBe("optimal");
    expect(s.value).toBeCloseTo(3, 12);
    expect(s.duals[0]).toBeCloseTo(-1, 12);
  });

  it("reports infeasible and unbounded problems", () => {
    expect(minimizeStandard([1, 1], [[1, 1]], [-1]).status).toBe("infeasible");
    expect(minimizeStandard([-1, 0], [[1, -1]], [1]).status).toBe("unbounded");
  });
});

describe("an MDP as a linear program", () => {
  it("both LPs agree with value iteration and with each other on every grid and discount", () => {
    for (const [, m] of grids()) {
      const r = solveMdpLp(m);
      const vi = viReference(m);
      expect(maxDiff(r.V, vi.V)).toBeLessThan(1e-8);
      expect(maxDiff(r.VFromDuals, vi.V)).toBeLessThan(1e-8);
      expect(Math.abs(r.primalObjective - r.dualObjective)).toBeLessThan(1e-9);
      for (let i = 0; i < r.states.length; i++) for (let a = 0; a < 4; a++) expect(Math.abs(r.x[i][a] - r.xFromDuals[i][a])).toBeLessThan(1e-8);
    }
  });

  it("the visit counts pick exactly one action per state, an optimal one, and the constraints hold", () => {
    for (const [, m] of grids()) {
      const r = solveMdpLp(m);
      r.states.forEach((s, i) => {
        const used = r.x[i].map((v, a) => [v, a] as const).filter(([v]) => v > 1e-9);
        expect(used.length).toBe(1);
        // every visited state is visited at least μ(s) = 1 times
        expect(r.x[i].reduce((t, v) => t + v, 0)).toBeGreaterThanOrEqual(1 - 1e-9);
        const a = ACTIONS[used[0][1]];
        expect(r.tight[i]).toContain(a);
        expect(qValue(m, r.V, s.r, s.c, a)).toBeCloseTo(r.V[s.r][s.c], 8);
        for (const b of ACTIONS) expect(r.V[s.r][s.c] - qValue(m, r.V, s.r, s.c, b)).toBeGreaterThan(-1e-8);
      });
    }
  });

  it("with weight only on the start, the start's value is right but unvisited values can be too high", () => {
    const m = presetMDP("shortVsLong");
    const r = solveMdpLp(m, { r: 1, c: 2 });
    const vi = viReference(m);
    expect(r.V[1][2]).toBeCloseTo(vi.V[1][2], 8);
    const wrong = r.states.filter((s) => Math.abs(r.V[s.r][s.c] - vi.V[s.r][s.c]) > 1e-7);
    expect(wrong.length).toBe(11);
    expect(r.x.filter((row) => row.every((v) => v < 1e-9)).length).toBe(18);
    // any feasible V is an upper bound on V*
    for (const s of r.states) expect(r.V[s.r][s.c]).toBeGreaterThanOrEqual(vi.V[s.r][s.c] - 1e-9);
    // with every state weighted, all values are right
    expect(maxDiff(solveMdpLp(m).V, vi.V)).toBeLessThan(1e-8);
  });

  it("the recorded table is recomputed", () => {
    const rows = LP_PRESETS.flatMap((name) => LP_GAMMAS.map((g) => lpRow(name, { ...presetMDP(name), gamma: g })));
    expect(rows.map((r) => [r.preset, r.gamma, r.states, r.constraints, r.primalPivots, r.dualPivots, r.viSweeps])).toEqual(LP_RECORDED);
    for (const r of rows) expect(r.diff).toBeLessThan(1e-8);
  });
});
