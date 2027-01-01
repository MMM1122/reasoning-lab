import { describe, expect, it } from "vitest";
import { mulberry32 } from "@/lib/random/rng";
import { bestArm, pickArm, postMean, scProblem, scRows, scRun, ucbIndex, voi, SC_RULES } from "@/lib/algorithms/selectComputation";
import { SC_RECORDED } from "@/labs/meta-reasoning/SelectComputationLab";

describe("selecting computations for the final choice", () => {
  it("the exact value of information matches a simulation of the Beta posterior", () => {
    const st = { s: [4, 2, 1], p: [7, 3, 4] };
    const rng = mulberry32(777);
    for (const [i, m] of [[0, 1], [1, 3], [2, 6]] as const) {
      const before = Math.max(...st.s.map((_, j) => postMean(st, j)));
      let total = 0;
      const n = 200000;
      for (let k = 0; k < n; k++) {
        // draw θ from the posterior Beta(s+1, p−s+1) as the max-free way: order statistic of uniforms
        const a = st.s[i] + 1;
        const b = st.p[i] - st.s[i] + 1;
        const u = Array.from({ length: a + b - 1 }, () => rng()).sort((x, y) => x - y);
        const theta = u[a - 1];
        let succ = 0;
        for (let j = 0; j < m; j++) if (rng() < theta) succ++;
        const s2 = st.s.slice();
        const p2 = st.p.slice();
        s2[i] += succ;
        p2[i] += m;
        total += Math.max(...s2.map((_, j) => postMean({ s: s2, p: p2 }, j))) - before;
      }
      expect(total / n).toBeCloseTo(voi(st, i, m), 3);
    }
  });

  it("UCB1 pulls every arm once first, then the largest index; the final choice is the highest posterior mean", () => {
    const pb = scProblem(10, 0, 300);
    const r = scRun(pb, "ucb1", 30, true);
    expect(r.steps.slice(0, 10).map((s) => s.arm)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    for (const st of r.steps.slice(10, -1)) expect(st.ucb[st.arm!]).toBe(Math.max(...st.ucb));
    const last = r.steps[r.steps.length - 1].state;
    expect(r.choice).toBe(bestArm(last));
    expect(ucbIndex({ s: [0], p: [0] }, 0, 1)).toBe(Infinity);
  });

  it("the information rules pull where value per pull is highest, and fall back to the least-pulled arm only when nothing has value", () => {
    const pb = scProblem(10, 1, 300);
    for (const rule of ["myopic", "lookahead"] as const) {
      const r = scRun(pb, rule, 30, true);
      let fb = 0;
      for (const st of r.steps.slice(0, -1)) {
        if (st.fallback) {
          fb++;
          if (rule === "myopic") expect(Math.max(...st.voi)).toBeLessThanOrEqual(1e-12);
          expect(st.state.p[st.arm!]).toBe(Math.min(...st.state.p));
        } else if (rule === "myopic") expect(st.voi[st.arm!]).toBe(Math.max(...st.voi));
      }
      expect(fb).toBe(r.fallbacks);
    }
    // a pull that cannot change the choice is worth nothing, even on the most uncertain arm
    expect(voi({ s: [3, 0], p: [3, 1] }, 1)).toBe(0);
    expect(pickArm({ s: [3, 0], p: [3, 1] }, "myopic", 4, 10)).toEqual({ arm: 1, fallback: true });
    expect(scRun(pb, "lookahead", 30).pulls).toEqual([2, 10, 1, 2, 3, 8, 1, 1, 1, 1]);
    expect(scRun(scProblem(10, 3, 300), "lookahead", 30).pulls).toEqual([19, 10, 1, 0, 0, 0, 0, 0, 0, 0]);
  });

  it("every rule sees the same outcomes, and uniform pulls round-robin", () => {
    const pb = scProblem(3, 5, 300);
    const runs = SC_RULES.map((r) => scRun(pb, r, 100));
    expect(runs[0].pulls).toEqual([34, 33, 33]);
    for (const r of runs) expect(r.pulls.reduce((a, b) => a + b, 0)).toBe(100);
    // arm 0's j-th pull is the same number for every rule: successes agree on a common prefix
    const a = scRun(pb, "uniform", 30, true).steps[30].state;
    const b = scRun(pb, "ucb1", 3, true).steps[3].state;
    expect(b.s[0]).toBe(pb.outcomes[0][0]);
    expect(a.s[0]).toBe(pb.outcomes[0].slice(0, 10).reduce((x, y) => x + y, 0));
  });

  it("the recorded table is recomputed exactly, and its claims hold", () => {
    expect(scRows()).toEqual(SC_RECORDED);
    const at = (k: number, n: number, r: string) => SC_RECORDED.find((x) => x.arms === k && x.budget === n && x.rule === r)!;
    for (const n of [30, 100, 300]) {
      const simple = SC_RULES.map((r) => at(3, n, r).simple);
      expect(Math.max(...simple) - Math.min(...simple)).toBeLessThanOrEqual(0.006 + 1e-9);
      expect(at(3, n, "ucb1").perPull).toBeLessThan(Math.min(at(3, n, "lookahead").perPull, at(3, n, "uniform").perPull));
    }
    expect(at(10, 30, "lookahead").simple).toBeLessThan(0.6 * at(10, 30, "ucb1").simple);
    expect(at(10, 100, "lookahead").simple).toBeLessThan(0.6 * at(10, 100, "ucb1").simple);
    expect(Math.abs(at(10, 300, "lookahead").simple - at(10, 300, "ucb1").simple)).toBeLessThanOrEqual(0.001 + 1e-9);
    expect(at(10, 30, "lookahead").perPull).toBeLessThan(at(10, 30, "ucb1").perPull);
    expect(at(10, 300, "ucb1").perPull).toBeLessThan(at(10, 300, "lookahead").perPull);
    const fb = SC_RECORDED.filter((r) => r.rule === "myopic").map((r) => r.fallback);
    expect(Math.min(...fb)).toBeCloseTo(0.71, 2);
    expect(Math.max(...fb)).toBeCloseTo(0.957, 3);
    expect(at(10, 30, "myopic").best).toBeGreaterThan(at(10, 30, "ucb1").best);
  }, 120000);
});
