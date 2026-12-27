import { describe, expect, it } from "vitest";
import { acceptProb, boardCost, boardOf, boltzmann, chainTable, costCounts, deepestLocalMin, exactRun, sampleRun, scheduleRow, scheduleTemps, SA_FAST, SA_LOG_C, SA_SLOW_END, SA_STEPS, SA_T0, SCHEDULES, temperature, type ChainTable } from "@/lib/algorithms/annealChain";
import { attackingPairs } from "@/lib/algorithms/localSearch";
import { ANNEAL_RECORDED } from "@/labs/constraints/AnnealLab";

describe("simulated annealing as a Markov chain", () => {
  it("counts boards by cost: n^n boards, and the cost-0 boards are the n-queens solutions", () => {
    const solutions: Record<number, number> = { 4: 2, 5: 10, 6: 4, 7: 40 };
    for (const n of [4, 5, 6, 7]) {
      const c = costCounts(n);
      expect(c.reduce((a, b) => a + b, 0)).toBe(n ** n);
      expect(c[0]).toBe(solutions[n]);
    }
    for (let i = 0; i < 4 ** 4; i++) expect(boardCost(boardOf(i, 4))).toBe(attackingPairs(boardOf(i, 4)));
  });

  it("the Boltzmann distribution normalises, matches a sum over boards, and favours solutions more as T falls", () => {
    const c = costCounts(4);
    const T = 0.7;
    const d = boltzmann(c, T);
    expect(d.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    let z = 0;
    let sol = 0;
    for (let i = 0; i < 256; i++) {
      const w = Math.exp(-boardCost(boardOf(i, 4)) / T);
      z += w;
      if (boardCost(boardOf(i, 4)) === 0) sol += w;
    }
    expect(d[0]).toBeCloseTo(sol / z, 12);
    expect(boltzmann(c, Infinity)[0]).toBeCloseTo(2 / 256, 12);
    const temps = [5, 2, 1, 0.5, 0.25, 0.1];
    const ps = temps.map((x) => boltzmann(costCounts(6), x)[0]);
    for (let i = 1; i < ps.length; i++) expect(ps[i]).toBeGreaterThan(ps[i - 1]);
  });

  it("at a fixed temperature the exact chain settles on the Boltzmann distribution (detailed balance)", () => {
    const tb = chainTable(4);
    for (const T of [2, 0.5]) {
      const r = exactRun(tb, new Array(3000).fill(T));
      expect(r.pSolution[3000]).toBeCloseTo(boltzmann(costCounts(4), T)[0], 6);
      const mean = boltzmann(costCounts(4), T).reduce((a, p, c) => a + p * c, 0);
      expect(r.meanCost[3000]).toBeCloseTo(mean, 6);
    }
  });

  it("the exact distribution agrees with seeded runs, and stopping at the first solution never does worse", () => {
    const tb = chainTable(4);
    const temps = new Array(60).fill(0.4);
    const r = exactRun(tb, temps);
    for (let k = 1; k <= 60; k++) {
      expect(r.pSolved[k]).toBeGreaterThanOrEqual(r.pSolved[k - 1] - 1e-12);
      expect(r.pSolved[k]).toBeGreaterThanOrEqual(r.pSolution[k] - 1e-12);
    }
    const runs = 4000;
    let ends = 0;
    let solved = 0;
    for (let s = 0; s < runs; s++) {
      const x = sampleRun(4, temps, 777 + s);
      if (boardCost(x.end) === 0) ends++;
      if (x.solvedAt !== null) solved++;
    }
    const sd = (p: number) => Math.sqrt((p * (1 - p)) / runs);
    expect(Math.abs(ends / runs - r.pSolution[60])).toBeLessThan(4 * sd(r.pSolution[60]));
    expect(Math.abs(solved / runs - r.pSolved[60])).toBeLessThan(4 * sd(r.pSolved[60]));
  });

  it("finds the depth of the deepest trap: 0 for 4 and 5 queens, SA_LOG_C for 6 queens, and hand-made landscapes", () => {
    expect(deepestLocalMin(chainTable(4))).toBe(0);
    expect(deepestLocalMin(chainTable(5))).toBe(0);
    expect(deepestLocalMin(chainTable(6))).toBe(SA_LOG_C);
    // a cycle of five states, each with its two neighbours as moves
    const ring = (costs: number[]): ChainTable => {
      const m = costs.length;
      const neighbour = new Int32Array(2 * m);
      for (let s = 0; s < m; s++) {
        neighbour[2 * s] = (s + 1) % m;
        neighbour[2 * s + 1] = (s + m - 1) % m;
      }
      return { n: 0, states: m, cost: Int32Array.from(costs), neighbour, moves: 2 };
    };
    // state 2 (cost 1) can leave over state 3 (cost 2) or state 1 (cost 3): depth 1
    expect(deepestLocalMin(ring([0, 3, 1, 2, 0]))).toBe(1);
    expect(deepestLocalMin(ring([0, 3, 1, 4, 0]))).toBe(2);
    expect(deepestLocalMin(ring([0, 1, 2, 3, 4]))).toBe(0);
  });

  it("schedules and the acceptance rule", () => {
    expect(temperature("fixed05", 7)).toBe(0.5);
    expect(temperature("fast", 10)).toBeCloseTo(SA_T0 * SA_FAST ** 10, 12);
    expect(temperature("slow", SA_STEPS)).toBeCloseTo(SA_SLOW_END, 12);
    expect(temperature("slow", 1)).toBeLessThan(SA_T0);
    expect(temperature("log", 1)).toBeCloseTo(SA_LOG_C / Math.LN2, 12);
    expect(scheduleTemps("log")).toHaveLength(SA_STEPS);
    expect(acceptProb(-3, 0.1)).toBe(1);
    expect(acceptProb(0, 0.1)).toBe(1);
    expect(acceptProb(2, 2)).toBeCloseTo(Math.exp(-1), 12);
    expect(acceptProb(1, 0)).toBe(0);
  });

  it("recorded schedule table and curves match a recomputation", () => {
    const tb = chainTable(6);
    for (const s of SCHEDULES) {
      const r = scheduleRow(s, tb);
      const want = ANNEAL_RECORDED.find((x) => x.schedule === s)!;
      expect(+r.finalT.toPrecision(4)).toBe(want.finalT);
      expect(+r.exactEnd.toFixed(4)).toBe(want.exactEnd);
      expect(+r.exactSolved.toFixed(4)).toBe(want.exactSolved);
      expect(+r.stationary.toFixed(4)).toBe(want.stationary);
      expect(r.sampledEnd).toBe(want.sampledEnd);
      expect(r.curve.map((x) => +x.toFixed(4))).toEqual(want.curve);
    }
  }, 600000);
});
