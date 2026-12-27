import { describe, expect, it } from "vitest";
import { gaussian, mulberry32 } from "@/lib/random/rng";
import { ladder, leftShare, modeSwitches, ptDensity, ptLogDensity, ptRow, ptRun, ptTrueLeft, swapProb, PT_BUDGET, PT_GAPS, PT_SIZES, PT_TMAX } from "@/lib/algorithms/tempering";
import { mhLogDensity } from "@/lib/algorithms/metropolis";
import { PT_RECORDED } from "@/labs/bayesian/TemperingLab";

describe("parallel tempering", () => {
  it("the targets: d = 3 is the Metropolis lab's mixture, and each density integrates to 1", () => {
    for (const x of [-5, -3, -0.5, 0, 2, 3, 7]) expect(ptLogDensity(x, 3)).toBeCloseTo(mhLogDensity("modes", x), 10);
    for (const d of PT_GAPS) {
      let z = 0;
      let left = 0;
      for (let x = -15; x < 15; x += 0.001) {
        z += ptDensity(x, d) * 0.001;
        if (x < 0) left += ptDensity(x, d) * 0.001;
      }
      expect(z).toBeCloseTo(1, 5);
      expect(left).toBeCloseTo(ptTrueLeft(d), 5);
    }
    expect(ptTrueLeft(3)).toBeCloseTo(0.30054, 5);
    expect(ptTrueLeft(5)).toBeCloseTo(0.3, 6);
    // far from both modes the log-sum-exp form stays finite
    expect(Number.isFinite(ptLogDensity(60, 5))).toBe(true);
  });

  it("temperature ladders are geometric from 1 to the top temperature", () => {
    expect(ladder(1)).toEqual([1]);
    expect(ladder(2)).toEqual([1, PT_TMAX]);
    const l = ladder(4);
    expect(l[0]).toBe(1);
    expect(l[3]).toBeCloseTo(PT_TMAX, 12);
    expect(l[1] / l[0]).toBeCloseTo(l[3] / l[2], 12);
  });

  it("the swap rule: always accept moving the better state to the colder chain, otherwise the Metropolis ratio of the joint density", () => {
    expect(swapProb(-6, -2, 1, 4)).toBe(1);
    expect(swapProb(-2, -6, 1, 4)).toBeCloseTo(Math.exp(-3), 12);
    // the ratio of the joint density after and before the swap
    const lx = -2.5;
    const ly = -7;
    const before = lx / 1 + ly / 3;
    const after = ly / 1 + lx / 3;
    expect(swapProb(lx, ly, 1, 3)).toBeCloseTo(Math.min(1, Math.exp(after - before)), 12);
  });

  it("swaps leave the joint tempered distribution stationary: exact draws stay exact after a swap", () => {
    // draw x ~ π^(1/1) and y ~ π^(1/T) exactly for d = 3 on a fine grid, apply one swap, and compare the cold marginal with π
    const d = 3;
    const T = 4;
    const grid = Array.from({ length: 1201 }, (_, i) => -12 + i * 0.02);
    const w1 = grid.map((x) => Math.exp(ptLogDensity(x, d)));
    const wT = grid.map((x) => Math.exp(ptLogDensity(x, d) / T));
    const z1 = w1.reduce((a, b) => a + b, 0);
    const zT = wT.reduce((a, b) => a + b, 0);
    const after = new Array<number>(grid.length).fill(0);
    for (let i = 0; i < grid.length; i++)
      for (let j = 0; j < grid.length; j++) {
        const p = (w1[i] / z1) * (wT[j] / zT);
        const a = swapProb(ptLogDensity(grid[i], d), ptLogDensity(grid[j], d), 1, T);
        after[j] += p * a;
        after[i] += p * (1 - a);
      }
    for (let i = 0; i < grid.length; i += 50) expect(after[i]).toBeCloseTo(w1[i] / z1, 10);
  });

  it("runs: K chains get the budget divided by K, one chain on the wide gap can stay stuck, and two chains find both modes", () => {
    for (const K of PT_SIZES) {
      const r = ptRun(K, 5, 123);
      expect(r.cold).toHaveLength(Math.floor(PT_BUDGET / K));
      expect(r.swapRate).toHaveLength(K - 1);
      if (K > 1) expect(r.swaps.filter((s) => s.pair === 0 && s.accepted).length).toBe(r.coldSwaps);
    }
    expect(ptRun(1, 5, 123).cold.every((x) => x < 0)).toBe(true);
    const two = ptRun(2, 5, 123);
    expect(leftShare(two.cold)).toBeGreaterThan(0.2);
    expect(leftShare(two.cold)).toBeLessThan(0.4);
    // the same seed gives the same run
    expect(ptRun(4, 3, 9).cold).toEqual(ptRun(4, 3, 9).cold);
  });

  it("counts mode switches with hysteresis and the left share", () => {
    expect(modeSwitches([-3, -0.5, 0.5, -0.5, 3, 0.2, -0.2, 3, -2])).toBe(2);
    expect(modeSwitches([0, 0.5, 2, -2, 2])).toBe(2);
    expect(leftShare([-1, 2, -3, 4])).toBe(0.5);
    // the same rule on a long random series
    const rng = mulberry32(5);
    const xs = Array.from({ length: 1000 }, () => gaussian(rng, 0, 3));
    let side = 0;
    let n = 0;
    for (const x of xs) {
      if (Math.abs(x) <= 1) continue;
      const s = Math.sign(x);
      if (side && s !== side) n++;
      side = s;
    }
    expect(modeSwitches(xs)).toBe(n);
  });

  it("recorded table matches a recomputation", () => {
    for (const want of PT_RECORDED) {
      const r = ptRow(want.K, want.d);
      expect(r.iterations).toBe(want.iterations);
      expect(+r.weightError.toFixed(4)).toBe(want.weightError);
      expect(r.stuck).toBe(want.stuck);
      expect(+r.switches.toFixed(2)).toBe(want.switches);
      expect(+r.swapRate.toFixed(4)).toBe(want.swapRate);
    }
  }, 120000);
});
