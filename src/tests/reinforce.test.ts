import { describe, expect, it } from "vitest";
import { corridorStep, corridorValue, corridorValues, P_STAR, PG_DEFAULTS, PG_METHODS, pgRow, runPg } from "@/lib/algorithms/reinforce";
import { PG_RECORDED } from "@/labs/reinforcement/PolicyGradientLab";
import { mulberry32 } from "@/lib/random/rng";

describe("policy gradient on the aliased short corridor", () => {
  it("the corridor's dynamics: deterministic policies never reach the goal", () => {
    expect([0, 1, 2].map((s) => corridorStep(s, 1))).toEqual([1, 0, 3]);
    expect([0, 1, 2].map((s) => corridorStep(s, 0))).toEqual([0, 2, 1]);
    let s = 0;
    for (let k = 0; k < 100; k++) s = corridorStep(s, 1);
    expect(s).not.toBe(3);
    expect(corridorStep(0, 0)).toBe(0);
  });
  it("the closed form matches the Bellman equations and simulated episodes", () => {
    for (const p of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      const V = corridorValues(p);
      expect(V[0]).toBeCloseTo(corridorValue(p), 9);
      expect(V[0]).toBeCloseTo(-1 + p * V[1] + (1 - p) * V[0], 9);
      expect(V[1]).toBeCloseTo(-1 + p * V[0] + (1 - p) * V[2], 9);
      expect(V[2]).toBeCloseTo(-1 + (1 - p) * V[1], 9);
    }
    const r = mulberry32(71);
    let total = 0;
    const N = 20000;
    for (let k = 0; k < N; k++) {
      let s = 0;
      while (s !== 3) (s = corridorStep(s, r() < 0.5 ? 1 : 0), total--);
    }
    expect(total / N).toBeCloseTo(-12, 0);
  });
  it("p* = 2 − √2 is the best aliased policy, and the ε-greedy policies are worth −44.21 and −82.11", () => {
    for (let k = 1; k < 1000; k++) expect(corridorValue(k / 1000)).toBeLessThanOrEqual(corridorValue(P_STAR) + 1e-12);
    expect(corridorValue(P_STAR)).toBeCloseTo(-11.657, 3);
    expect(corridorValue(0.95)).toBeCloseTo(-44.21, 2);
    expect(corridorValue(0.05)).toBeCloseTo(-82.11, 2);
  });
  it("the REINFORCE update is an unbiased estimate of the gradient of J with respect to the preference", () => {
    const p = 0.3,
      alpha = 1e-9,
      N = 20000;
    let sum = 0;
    for (let k = 0; k < N; k++) sum += runPg("reinforce", { ...PG_DEFAULTS.reinforce, alpha, p0: p, episodes: 1, seed: 1000 + k }).episodes[0].dPref / alpha;
    const h = 1e-5;
    const dJdp = (corridorValue(p + h) - corridorValue(p - h)) / (2 * h);
    // z = logit p, so dJ/dz = dJ/dp · p(1 − p)
    expect(sum / N / (dJdp * p * (1 - p))).toBeGreaterThan(0.9);
    expect(sum / N / (dJdp * p * (1 - p))).toBeLessThan(1.1);
  }, 60000);
  it("ε-greedy action values can only reach π(right) = ε/2 or 1 − ε/2", () => {
    for (const seed of [72, 73, 74]) for (const e of runPg("egreedy", { ...PG_DEFAULTS.egreedy, episodes: 300, seed }).episodes) expect([0.05, 0.95]).toContain(Number(e.p.toFixed(10)));
  });
  it("runs are reproducible, and REINFORCE with a baseline settles near p*", () => {
    for (const m of PG_METHODS) expect(runPg(m, { ...PG_DEFAULTS[m], episodes: 200, seed: 75 })).toEqual(runPg(m, { ...PG_DEFAULTS[m], episodes: 200, seed: 75 }));
    const finals = [76, 77, 78, 79, 80].map((seed) => runPg("baseline", { ...PG_DEFAULTS.baseline, episodes: 2000, seed }).p);
    finals.forEach((p) => expect(Math.abs(p - P_STAR)).toBeLessThan(0.08));
  });
  it("the recorded table is what the learners produce", () => {
    for (const m of PG_METHODS) {
      const row = pgRow(m);
      expect({ p: row.p, value: row.value }).toEqual(PG_RECORDED[m]);
    }
  }, 60000);
});
