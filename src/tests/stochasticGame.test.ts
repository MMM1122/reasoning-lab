import { describe, expect, it } from "vitest";
import { againstBestResponse, againstUniform, naiveMax, pursuit, PURSUIT_GAMMA, PURSUIT_LAYOUTS, qMatrix, randomGame, randomGamesRow, sgRow, shapley, solveMatrixGame, type StochasticGame } from "@/lib/algorithms/stochasticGame";
import { SG_RECORDED } from "@/labs/multi-agent/StochasticGameLab";
import { mulberry32 } from "@/lib/random/rng";

const dot = (p: number[], col: number[]) => p.reduce((t, x, i) => t + x * col[i], 0);

describe("zero-sum stochastic games", () => {
  it("the matrix-game solver finds the value and optimal strategies of known games", () => {
    const mp = solveMatrixGame([
      [1, -1],
      [-1, 1],
    ]);
    expect(mp.value).toBeCloseTo(0, 9);
    expect(mp.p[0]).toBeCloseTo(0.5, 9);
    const g = solveMatrixGame([
      [5, -1],
      [-2, 2],
    ]);
    expect(g.value).toBeCloseTo(0.8, 9);
    expect(g.p[0]).toBeCloseTo(0.4, 9);
    expect(g.q[0]).toBeCloseTo(0.3, 9);
    const saddle = solveMatrixGame([
      [3, 1],
      [4, 2],
    ]);
    expect(saddle.value).toBeCloseTo(2, 9);
    expect(saddle.p).toEqual([0, 1]);
    expect(saddle.q[1]).toBeCloseTo(1, 9);
  });
  it("on random matrices the row strategy guarantees the value against every column and the column strategy holds every row to it", () => {
    const r = mulberry32(5);
    for (let k = 0; k < 200; k++) {
      const m = 1 + Math.floor(r() * 5),
        n = 1 + Math.floor(r() * 5);
      const M = Array.from({ length: m }, () => Array.from({ length: n }, () => Math.round((r() * 20 - 10) * 10) / 10));
      const s = solveMatrixGame(M);
      expect(s.p.reduce((a, x) => a + x, 0)).toBeCloseTo(1, 9);
      expect(s.q.reduce((a, x) => a + x, 0)).toBeCloseTo(1, 9);
      for (let j = 0; j < n; j++) expect(dot(s.p, M.map((row) => row[j]))).toBeGreaterThanOrEqual(s.value - 1e-9);
      for (let i = 0; i < m; i++) expect(dot(s.q, M[i])).toBeLessThanOrEqual(s.value + 1e-9);
    }
  });
  it("with one opponent action Shapley's iteration is ordinary value iteration, and the converged values satisfy the game Bellman equation", () => {
    const g0 = randomGame(4, 3, 0.8, 41);
    const single: StochasticGame = { ...g0, nB: g0.nB.map(() => 1) };
    const sh = shapley(single);
    const vi = naiveMax(single);
    sh.V.forEach((v, s) => expect(v).toBeCloseTo(vi.V[s], 6));
    const g = randomGame(6, 3, 0.9, 42);
    const full = shapley(g);
    full.V.forEach((v, s) => expect(solveMatrixGame(qMatrix(g, full.V, s)).value).toBeCloseTo(v, 6));
  });
  it("the iterates contract toward the fixed point by at least γ per sweep", () => {
    const g = randomGame(5, 3, 0.7, 43);
    const sh = shapley(g, 1e-12);
    const err = sh.history.map((V) => Math.max(...V.map((x, s) => Math.abs(x - sh.V[s]))));
    for (let k = 1; k < Math.min(err.length, 30); k++) expect(err[k]).toBeLessThanOrEqual(0.7 * err[k - 1] + 1e-9);
  });
  it("the best-response evaluation matches brute force over the opponent's deterministic policies", () => {
    for (const seed of [44, 45, 46]) {
      const g = randomGame(2, 2, 0.9, seed);
      const r = mulberry32(seed);
      const pol = [0, 1].map(() => {
        const x = r();
        return [x, 1 - x];
      });
      const br = againstBestResponse(g, pol);
      let best = [Infinity, Infinity];
      for (const b0 of [0, 1])
        for (const b1 of [0, 1]) {
          const bs = [b0, b1];
          // policy evaluation of the joint fixed policies: V = r + γ P V, iterated
          let V = [0, 0];
          for (let it = 0; it < 2000; it++) V = V.map((_, s) => pol[s].reduce((t, pa, a) => t + pa * (g.R(s, a, bs[s]) + g.gamma * g.P(s, a, bs[s]).reduce((u, [s2, p]) => u + p * V[s2], 0)), 0));
          best = best.map((x, s) => Math.min(x, V[s]));
        }
      br.forEach((v, s) => expect(v).toBeCloseTo(best[s], 6));
    }
  });
  it("Shapley's policy secures its value against a best responder, and the naive plan never beats it", () => {
    for (const g of [pursuit(PURSUIT_LAYOUTS.open3, PURSUIT_GAMMA), randomGame(5, 3, 0.9, 47), randomGame(8, 2, 0.9, 48)]) {
      const sh = shapley(g);
      const secured = againstBestResponse(g, sh.policyA);
      secured.forEach((v, s) => expect(v).toBeCloseTo(sh.V[s], 5));
      const nv = naiveMax(g);
      againstBestResponse(g, nv.policy).forEach((v, s) => expect(v).toBeLessThanOrEqual(sh.V[s] + 1e-6));
      againstUniform(g, nv.policy).forEach((v, s) => expect(v).toBeCloseTo(nv.V[s], 6));
    }
    const p = pursuit(PURSUIT_LAYOUTS.open3, PURSUIT_GAMMA);
    const sh = shapley(p);
    expect(p.states).toBe(48);
    sh.V.forEach((v) => (expect(v).toBeGreaterThanOrEqual(0), expect(v).toBeLessThanOrEqual(10 + 1e-9)));
    const corner = p.index(0, 4);
    expect(sh.V[corner]).toBeCloseTo(0.703, 3);
    expect(sh.policyA[corner].filter((x) => x > 1e-6).length).toBe(3);
    // the 3 × 3 grid is symmetric under the left–right mirror
    const mirror = (cell: number) => p.cells.findIndex(([y, x]) => y === p.cells[cell][0] && x === 2 - p.cells[cell][1]);
    for (let s = 0; s < p.states; s++) {
      const [r, c] = p.pair(s);
      expect(sh.V[p.index(mirror(r), mirror(c))]).toBeCloseTo(sh.V[s], 6);
    }
  });
  it("the recorded comparison table is what the algorithms produce", () => {
    const rows = [
      ...Object.entries(PURSUIT_LAYOUTS).map(([k, l]) => sgRow(k, pursuit(l, PURSUIT_GAMMA))),
      randomGamesRow(5, 2),
      randomGamesRow(5, 3),
      randomGamesRow(10, 3),
    ];
    expect(rows.map((r) => [r.game, r.shapley, r.naiveExpects, r.naiveExploited, r.shapleyVsUniform, r.mixedShare])).toEqual(SG_RECORDED);
  }, 120000);
});
