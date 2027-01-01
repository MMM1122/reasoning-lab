import { describe, expect, it } from "vitest";
import { mulberry32, gaussian } from "@/lib/random/rng";
import { discreteVoc, gain, policyKey, update, vocProblem, vocRows, vocRun, VOC_MAX, VOC_POLICIES } from "@/lib/algorithms/voc";
import { VOC_RECORDED } from "@/labs/meta-reasoning/VocLab";

describe("the value of computation", () => {
  it("the closed-form gain matches a simulation of the belief update", () => {
    const b = { m: [0.3, 0.5, -0.2], v: [0.8, 0.4, 1] };
    const rng = mulberry32(4242);
    for (const [i, sigma, m] of [[0, 1, 1], [2, 3, 1], [0, 2, 5]] as const) {
      let total = 0;
      const n = 200000;
      for (let k = 0; k < n; k++) {
        // draw the true value from the belief, then m observations, and update
        const mu = b.m[i] + Math.sqrt(b.v[i]) * gaussian(rng);
        let bb = b;
        for (let j = 0; j < m; j++) bb = update(bb, i, mu + sigma * gaussian(rng), sigma);
        total += Math.max(...bb.m) - Math.max(...b.m);
      }
      expect(total / n).toBeCloseTo(gain(b, i, sigma, m), 2);
    }
  });

  it("the update is Bayes' rule for a normal prior and a normal observation", () => {
    const b = update({ m: [0, 1], v: [1, 0.5] }, 1, 3, 1);
    // precision 2 + 1 = 3, mean (1·2 + 3·1)/3
    expect(b.v[1]).toBeCloseTo(1 / 3, 12);
    expect(b.m[1]).toBeCloseTo(5 / 3, 12);
    expect(b.m[0]).toBe(0);
    expect(b.v[0]).toBe(1);
  });

  it("a computation that cannot change the choice is worth nothing, and the discrete case is E[max] minus the current best", () => {
    expect(discreteVoc([[3, 0.5], [-1, 0.5]], 1.5)).toBeCloseTo(0.75, 12);
    expect(discreteVoc([[1.4, 0.5], [0.6, 0.5]], 1.5)).toBe(0);
    expect(gain({ m: [0, 1], v: [0, 1] }, 0, 1)).toBe(0);
    // a distant action is worth far less than a close one with the same uncertainty
    expect(gain({ m: [-3, 0, 0], v: [1, 1, 1] }, 0, 1)).toBeLessThan(gain({ m: [-0.1, 0, 0], v: [1, 1, 1] }, 0, 1) / 20);
  });

  it("fixed policies compute round-robin, and the myopic controller stops exactly when no computation is worth its cost", () => {
    const pb = vocProblem(0, 3);
    const f = vocRun(pb, 3, 0.01, { kind: "fixed", n: 12 });
    expect(f.computations).toBe(12);
    expect(f.steps.slice(0, 12).map((s) => s.action)).toEqual([0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3]);
    for (const c of [0.001, 0.03]) {
      const r = vocRun(pb, 3, c, { kind: "myopic" });
      for (const st of r.steps.slice(0, -1)) expect(Math.max(...st.gains)).toBeGreaterThan(c);
      const last = r.steps[r.steps.length - 1];
      expect(last.action).toBeNull();
      expect(r.computations === VOC_MAX || Math.max(...last.gains) <= c).toBe(true);
      expect(r.net).toBeCloseTo(pb.mu[r.choice] - c * r.computations, 12);
    }
    expect(vocRun(pb, 3, 0.001, { kind: "myopic" }).computations).toBe(14);
    expect(vocRun(pb, 3, 0.001, { kind: "lookahead" }).computations).toBe(51);
  });

  it("the recorded table is recomputed exactly, and its claims hold", () => {
    expect(vocRows()).toEqual(VOC_RECORDED);
    const at = (s: number, c: number, p: string) => VOC_RECORDED.find((r) => r.sigma === s && r.cost === c && r.policy === p)!;
    const fixed = VOC_POLICIES.map(policyKey).filter((k) => k.startsWith("fixed"));
    for (const s of [1, 3])
      for (const c of [0.001, 0.01, 0.03, 0.1]) {
        const best = Math.max(...fixed.map((k) => at(s, c, k).net));
        // myopic beats every fixed count except at the lowest cost; look-ahead is never worse than myopic
        if (c === 0.001) expect(at(s, c, "myopic").net).toBeLessThan(at(s, c, "fixed40").net);
        else expect(at(s, c, "myopic").net).toBeGreaterThan(best);
        expect(at(s, c, "lookahead").net).toBeGreaterThanOrEqual(at(s, c, "myopic").net);
      }
    expect(at(1, 0.001, "fixed40").net - at(1, 0.001, "myopic").net).toBeCloseTo(0.01, 3);
    expect(at(3, 0.001, "fixed40").net - at(3, 0.001, "myopic").net).toBeCloseTo(0.066, 3);
    // 40 computations are nearly the best when computation is almost free and the worst at c = 0.1
    expect(at(1, 0.1, "fixed40").net).toBeLessThan(0);
    expect(at(3, 0.001, "myopic").computations).toBeCloseTo(13.1, 1);
  }, 120000);
});
