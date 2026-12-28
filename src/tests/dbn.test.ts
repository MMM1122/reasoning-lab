import { describe, expect, it } from "vitest";
import { bit, dbnRow, dbnTransitionParams, DBN_COUPLINGS, DBN_NS, hmmTransitionParams, marginalsOf, pNext, predictFactored, predictJoint, productJoint, runFilters, simulate, updateFactored, updateJoint, type DbnParams } from "@/lib/algorithms/dbn";
import { DBN_RECORDED } from "@/labs/bayesian/DbnLab";
import { mulberry32 } from "@/lib/random/rng";

const trans = (s: number, s2: number, p: DbnParams) => {
  let v = 1;
  for (let i = 0; i < p.n; i++) {
    const p1 = pNext(i, bit(s, i), i ? bit(s, i - 1) : 0, p.coupling);
    v *= bit(s2, i) ? p1 : 1 - p1;
  }
  return v;
};
const randomBelief = (N: number, seed: number) => {
  const r = mulberry32(seed);
  const b = Float64Array.from({ length: N }, () => r());
  const z = b.reduce((a, x) => a + x, 0);
  return b.map((x) => x / z);
};

describe("dynamic Bayesian networks", () => {
  it("the stepwise prediction equals the full sum over previous states, at n · 2^(n+1) multiplications", () => {
    for (const n of [1, 2, 3, 4, 5])
      for (const coupling of [0, 0.4, 1]) {
        const p = { n, coupling, accuracy: 0.8 };
        const b = randomBelief(2 ** n, 10 * n + coupling * 10);
        const { b: got, mults } = predictJoint(b, p);
        expect(mults).toBe(n * 2 ** (n + 1));
        for (let s2 = 0; s2 < 2 ** n; s2++) {
          let want = 0;
          for (let s = 0; s < 2 ** n; s++) want += b[s] * trans(s, s2, p);
          expect(got[s2]).toBeCloseTo(want, 12);
        }
      }
  });
  it("exact filtering equals brute-force enumeration over every state sequence", () => {
    const p = { n: 2, coupling: 0.7, accuracy: 0.75 };
    const T = 4;
    const traj = simulate(p, T, 5);
    const { steps } = runFilters(p, traj);
    const N = 4;
    const post = new Array(N).fill(0);
    const walk = (t: number, s: number, w: number) => {
      if (t === T) return void (post[s] += w);
      for (let s2 = 0; s2 < N; s2++) {
        let l = 1;
        for (let i = 0; i < p.n; i++) l *= bit(s2, i) === bit(traj.obs[t + 1], i) ? p.accuracy : 1 - p.accuracy;
        walk(t + 1, s2, w * trans(s, s2, p) * l);
      }
    };
    for (let s = 0; s < N; s++) walk(0, s, 1 / N);
    const z = post.reduce((a, x) => a + x, 0);
    for (let s = 0; s < N; s++) expect(steps[T].exact[s]).toBeCloseTo(post[s] / z, 12);
  });
  it("on a product belief the factored prediction and update give the exact marginals", () => {
    const r = mulberry32(3);
    for (let k = 0; k < 20; k++) {
      const p = { n: 4, coupling: r(), accuracy: 0.6 + 0.35 * r() };
      const m = [r(), r(), r(), r()];
      const pj = marginalsOf(predictJoint(productJoint(m), p).b, 4);
      const pf = predictFactored(m, p).m;
      pf.forEach((x, i) => expect(x).toBeCloseTo(pj[i], 12));
      const o = Math.floor(r() * 16);
      const uj = marginalsOf(updateJoint(productJoint(m), o, p).b, 4);
      updateFactored(m, o, p).forEach((x, i) => expect(x).toBeCloseTo(uj[i], 12));
    }
  });
  it("with no coupling the factored filter is exact; with coupling it is not", () => {
    const p = { n: 5, coupling: 0, accuracy: 0.8 };
    for (const st of runFilters(p, simulate(p, 30, 9)).steps) {
      st.factored.forEach((x, i) => expect(x).toBeCloseTo(st.exactMarg[i], 12));
      expect(st.tv).toBeLessThan(1e-12);
    }
    const q = { ...p, coupling: 0.8 };
    expect(Math.max(...runFilters(q, simulate(q, 30, 9)).steps.map((s) => s.margErr))).toBeGreaterThan(0.05);
  });
  it("exact beliefs sum to 1 and the factored marginals stay probabilities", () => {
    const p = { n: 4, coupling: 0.6, accuracy: 0.8 };
    for (const st of runFilters(p, simulate(p, 40, 2)).steps) {
      expect(st.exact.reduce((a, x) => a + x, 0)).toBeCloseTo(1, 12);
      for (const x of st.factored) expect(x >= 0 && x <= 1).toBe(true);
    }
  });
  it("parameter counts", () => {
    expect([2, 3, 4, 6, 10].map(dbnTransitionParams)).toEqual([6, 10, 14, 22, 38]);
    expect([2, 3, 4, 6, 10].map(hmmTransitionParams)).toEqual([12, 56, 240, 4032, 1047552]);
  });
  it("the recorded table matches a fresh run", () => {
    const fresh = DBN_NS.flatMap((n) => DBN_COUPLINGS.map((c) => dbnRow(n, c))).map((r) => [r.n, r.coupling, r.meanErr, r.maxErr, r.meanTv, r.disagree, r.earlyErr, r.lateErr, r.exactMults, r.factoredMults]);
    expect(fresh).toEqual(DBN_RECORDED);
  }, 60000);
});
