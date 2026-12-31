import { describe, expect, it } from "vitest";
import { conditionalLogLik, conditionalMoments, crfMarginals, crfRow, features, fitConditional, fitSymmetric, fitTwoRate, referenceErrors, testPair, trainingSet, trueWeights, CRF_NOISE, CRF_SIZES, CRF_SOURCES, type Weights } from "@/lib/algorithms/crf";
import { exactPosterior, logScore, pairSums, toSpins, MRF_N, MRF_STATES } from "@/lib/algorithms/mrf";
import { CRF_RECORDED, CRF_REFERENCE } from "@/labs/bayesian/CrfLab";

/** Brute-force log-weight of x given y straight from the definition. */
const direct = (x: number, y: number, w: Weights) => {
  const xs = toSpins(x);
  const ys = toSpins(y);
  return w[0] * pairSums()[x] + w[1] * xs.reduce((a, v, i) => a + v * ys[i], 0) + w[2] * xs.reduce((a, v) => a + v, 0);
};

describe("conditional random fields on the pixel grid", () => {
  it("features and ln Z(y) agree with a direct sum over all 65,536 images", () => {
    const y = testPair("asymmetric", 3).y;
    const w: Weights = [0.4, 0.9, -0.3];
    let z = 0;
    for (let s = 0; s < MRF_STATES; s++) z += Math.exp(direct(s, y, w));
    expect(conditionalMoments(y, w).logZ).toBeCloseTo(Math.log(z), 9);
    for (const x of [0, 0xffff, 0x1234, y]) {
      const f = features(x, y);
      expect(w[0] * f[0] + w[1] * f[1] + w[2] * f[2]).toBeCloseTo(direct(x, y, w), 10);
    }
  });

  it("with b = 0 the CRF's marginals are those of the Markov network in the earlier lab", () => {
    const y = testPair("symmetric", 5).y;
    const ex = exactPosterior(y, 0.5, 0.7);
    const m = crfMarginals(y, [0.5, 0.7, 0]);
    for (let i = 0; i < MRF_N; i++) expect(m[i]).toBeCloseTo(ex.marginals[i], 10);
    expect(logScore(y, y, 0.5, 0.7)).toBeCloseTo(direct(y, y, [0.5, 0.7, 0]), 10);
  });

  it("expected features are the gradient of ln Z(y), and the covariance its Hessian", () => {
    const y = testPair("asymmetric", 8).y;
    const w: Weights = [0.3, 0.6, 0.2];
    const m = conditionalMoments(y, w);
    const e = 1e-5;
    for (let i = 0; i < 3; i++) {
      const up = [...w] as Weights;
      const down = [...w] as Weights;
      up[i] += e;
      down[i] -= e;
      expect((conditionalMoments(y, up).logZ - conditionalMoments(y, down).logZ) / (2 * e)).toBeCloseTo(m.mean[i], 5);
      for (let j = 0; j < 3; j++) expect((conditionalMoments(y, up).mean[j] - conditionalMoments(y, down).mean[j]) / (2 * e)).toBeCloseTo(m.cov[3 * i + j], 3);
    }
  });

  it("the conditional fit maximises the conditional likelihood, and its gradient there is zero", () => {
    const pairs = trainingSet("asymmetric", 20, 2);
    const { w } = fitConditional(pairs);
    const best = conditionalLogLik(pairs, w);
    for (let i = 0; i < 3; i++)
      for (const d of [-0.03, 0.03]) {
        const v = [...w] as Weights;
        v[i] += d;
        expect(conditionalLogLik(pairs, v)).toBeLessThan(best);
      }
    const g = [0, 0, 0];
    for (const { x, y } of pairs) {
      const f = features(x, y);
      const m = conditionalMoments(y, w);
      for (let i = 0; i < 3; i++) g[i] += f[i] - m.mean[i];
    }
    for (const v of g) expect(Math.abs(v)).toBeLessThan(1e-5);
  });

  it("the joint fits count flips: one rate gives b = 0, two rates recover the source's weights, and a one-rate source gives b ≈ 0", () => {
    expect(trueWeights("symmetric")[1]).toBeCloseTo(0.5 * Math.log(4), 12);
    expect(trueWeights("symmetric")[2]).toBeCloseTo(0, 12);
    const big = Array.from({ length: 4 }, (_, d) => trainingSet("asymmetric", CRF_SIZES[2], d)).flat();
    expect(fitSymmetric(big).w[2]).toBe(0);
    const two = fitTwoRate(big).w;
    const truth = trueWeights("asymmetric");
    expect(Math.abs(two[1] - truth[1])).toBeLessThan(0.08);
    expect(Math.abs(two[2] - truth[2])).toBeLessThan(0.08);
    expect(CRF_NOISE.asymmetric.up).toBeGreaterThan(CRF_NOISE.asymmetric.down);
  });

  it("data are reproducible, and the reference errors match the recorded ones", () => {
    expect(trainingSet("symmetric", 20, 4)).toEqual(trainingSet("symmetric", 20, 4));
    expect(testPair("asymmetric", 9)).toEqual(testPair("asymmetric", 9));
    for (const s of CRF_SOURCES) {
      const r = referenceErrors(s);
      expect(r.noisy).toBeCloseTo(CRF_REFERENCE[s].noisy, 6);
      expect(r.truth).toBeCloseTo(CRF_REFERENCE[s].truth, 6);
    }
  });

  it("the recorded comparison table matches a fresh computation", () => {
    for (const rec of CRF_RECORDED) {
      const r = crfRow(rec.source, rec.n);
      for (const m of ["crf", "symmetric", "twoRate"] as const) {
        expect(r.errors[m]).toBeCloseTo(rec.errors[m], 4);
        for (let i = 0; i < 3; i++) expect(r.weights[m][i]).toBeCloseTo(rec.weights[m][i], 2);
      }
      expect(r.crfWins).toBe(rec.crfWins);
      expect(r.crfLosses).toBe(rec.crfLosses);
    }
  }, 300000);
});
