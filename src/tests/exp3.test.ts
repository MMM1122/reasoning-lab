import { describe, expect, it } from "vitest";
import { advRows, BANDIT_T, betaWinProb, choose, ENVS, exp3Gamma, exp3Probs, LEARNERS, newLearner, observe, play, pullProbs } from "@/lib/algorithms/exp3";
import { ADV_RECORDED, EXP3_BOUND } from "@/labs/reinforcement/AdversarialBandit";
import { mulberry32 } from "@/lib/random/rng";

describe("adversarial bandits", () => {
  it("EXP3's probabilities sum to 1, keep every arm at γ/K or more, and follow the weights", () => {
    const p = exp3Probs([2, 1, 1].map(Math.log), 0.3);
    expect(p[0]).toBeCloseTo(0.45, 12);
    expect(p[1]).toBeCloseTo(0.275, 12);
    const r = mulberry32(4);
    for (let k = 0; k < 50; k++) {
      const lw = [r() * 30, r() * 30, r() * 30];
      const g = r();
      const q = exp3Probs(lw, g);
      expect(q.reduce((a, x) => a + x, 0)).toBeCloseTo(1, 12);
      for (const x of q) expect(x).toBeGreaterThanOrEqual(g / 3 - 1e-12);
    }
    expect(exp3Gamma(2, 1000)).toBeCloseTo(0.0284, 4);
  });
  it("the importance-weighted estimate is unbiased: averaged over the draw, x̂_i equals x_i", () => {
    const p = exp3Probs([0.4, -1, 2], 0.2);
    const x = [0.3, 1, 0];
    for (let i = 0; i < 3; i++) expect(p[i] * (x[i] / p[i])).toBeCloseTo(x[i], 12);
    // and the sampler follows the probabilities
    const L = newLearner("exp3-0.1", 1000, 2);
    L.logW = [1.5, 0];
    const q = pullProbs(L);
    const rng = mulberry32(9);
    let c0 = 0;
    for (let i = 0; i < 20000; i++) if (choose(L, rng) === 0) c0++;
    expect(Math.abs(c0 / 20000 - q[0])).toBeLessThan(0.01);
  });
  it("Thompson's pull probability by integration matches known values and sampling", () => {
    expect(betaWinProb(1, 1, 1, 1)).toBeCloseTo(0.5, 6);
    expect(betaWinProb(2, 1, 1, 1)).toBeCloseTo(2 / 3, 5);
    expect(betaWinProb(3, 5, 5, 3) + betaWinProb(5, 3, 3, 5)).toBeCloseTo(1, 5);
    const L = newLearner("thompson", 100, 2);
    L.N = [6, 4];
    L.S = [4.5, 1];
    const p0 = pullProbs(L)[0];
    const rng = mulberry32(2);
    let c0 = 0;
    for (let i = 0; i < 20000; i++) if (choose(L, rng) === 0) c0++;
    expect(Math.abs(c0 / 20000 - p0)).toBeLessThan(0.01);
  });
  it("greedy and UCB1 are deterministic, ε-greedy mixes in ε/K, and observe updates only the pulled arm", () => {
    for (const kind of ["greedy", "ucb"] as const) {
      const L = newLearner(kind, 100, 2);
      observe(L, 0, 1, 1);
      observe(L, 1, 0, 1);
      expect(pullProbs(L).sort()).toEqual([0, 1]);
    }
    const E = newLearner("epsilon", 100, 2);
    observe(E, 0, 1, 1);
    observe(E, 1, 0, 1);
    expect(pullProbs(E)[0]).toBeCloseTo(0.95, 12);
    const X = newLearner("exp3", 100, 2);
    observe(X, 1, 1, 0.25);
    expect(X.logW[0]).toBe(0);
    expect(X.logW[1]).toBeCloseTo((X.gamma * 4) / 2, 12);
  });
  it("the adversary takes everything from the deterministic learners, and every learner faces the same oblivious table", () => {
    for (const kind of ["greedy", "ucb"] as const) {
      const r = play(kind, "adversary", 400, 3);
      expect(r.reward).toBe(0);
      expect(r.regret).toBeGreaterThanOrEqual(200);
    }
    for (const env of ["stationary", "switching"] as const) {
      const totals = LEARNERS.map((l) => play(l, env, 300, 5).armTotals.join(","));
      expect(new Set(totals).size).toBe(1);
    }
  });
  it("EXP3's mean regret on every sequence stays within its guarantee", () => {
    expect(EXP3_BOUND).toBeCloseTo(97.61, 2);
    for (const env of ENVS) expect(ADV_RECORDED.find((r) => r[0] === env && r[1] === "exp3")![2]).toBeLessThan(EXP3_BOUND);
  });
  it("the recorded table matches a fresh run", () => {
    const fresh = ENVS.flatMap((e) => advRows(e, BANDIT_T)).map((r) => [r.env, r.learner, r.meanRegret, r.worstRegret, r.meanReward]);
    expect(fresh).toEqual(ADV_RECORDED);
  }, 120000);
});
