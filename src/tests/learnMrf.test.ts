import { describe, expect, it } from "vitest";
import { agreementCounts, avgLogLik, avgPseudoLik, dataset, fit, learnRow, localSums, meanAgreement, mlEstimate, partition, plEstimate, ML_J_MAX, ML_SIZES, ML_J_TRUES } from "@/lib/algorithms/learnMrf";
import { pairSums, pixelConditional, toMask, toSpins, MRF_EDGES, MRF_N, MRF_NEIGHBOURS, MRF_STATES } from "@/lib/algorithms/mrf";
import { LEARN_MRF_RECORDED } from "@/labs/bayesian/LearnMrfLab";

describe("learning a Markov network's coupling", () => {
  it("agreement counts cover every image, and at J = 0 the 24 pair terms are uncorrelated", () => {
    const c = agreementCounts();
    expect(c.reduce((a, v) => a + v, 0)).toBe(MRF_STATES);
    expect(c[2 * MRF_EDGES.length]).toBe(2);
    const p0 = partition(0);
    expect(p0.logZ).toBeCloseTo(MRF_N * Math.log(2), 10);
    expect(p0.mean).toBeCloseTo(0, 10);
    expect(p0.variance).toBeCloseTo(MRF_EDGES.length, 10);
  });

  it("ln Z, its derivative E[S] and its second derivative Var[S] agree with a direct sum and finite differences", () => {
    const J = 0.7;
    const p = pairSums();
    let z = 0;
    for (let s = 0; s < MRF_STATES; s++) z += Math.exp(J * p[s]);
    const { logZ, mean, variance } = partition(J);
    expect(logZ).toBeCloseTo(Math.log(z), 9);
    const h = 1e-4;
    expect((partition(J + h).logZ - partition(J - h).logZ) / (2 * h)).toBeCloseTo(mean, 5);
    expect((partition(J + h).mean - partition(J - h).mean) / (2 * h)).toBeCloseTo(variance, 4);
    expect(variance).toBeGreaterThan(0);
  });

  it("maximum likelihood matches expected to observed agreement and maximises the log-likelihood", () => {
    for (const J of [0.1, 0.4, 0.6, 0.9]) expect(mlEstimate(partition(J).mean)).toBeCloseTo(J, 8);
    const sBar = 13.25;
    const j = mlEstimate(sBar);
    expect(partition(j).mean).toBeCloseTo(sBar, 6);
    for (const d of [-0.05, 0.05]) expect(avgLogLik(j + d, sBar)).toBeLessThan(avgLogLik(j, sBar));
  });

  it("the pseudo-likelihood is the product of exact pixel conditionals, and its estimate is its maximum", () => {
    const images = dataset(0.5, 20, 3);
    const locals = localSums(images);
    const J = 0.37;
    let direct = 0;
    for (const s of images) {
      const x = toSpins(s);
      for (let i = 0; i < MRF_N; i++) {
        const up = pixelConditional(MRF_NEIGHBOURS[i].reduce((a, k) => a + x[k], 0), 0, J, 0);
        direct += Math.log(x[i] > 0 ? up : 1 - up);
      }
    }
    expect(avgPseudoLik(J, locals, images.length)).toBeCloseTo(direct / images.length, 10);
    const j = plEstimate(locals);
    for (const d of [-0.02, 0.02]) expect(avgPseudoLik(j + d, locals, images.length)).toBeLessThan(avgPseudoLik(j, locals, images.length));
  });

  it("all-one-colour data send both estimates to the cap; a two-block image sends only pseudo-likelihood there", () => {
    const uniform = fit([0, MRF_STATES - 1, 0]);
    expect(uniform.sBar).toBe(MRF_EDGES.length);
    expect(uniform.ml).toBe(ML_J_MAX);
    expect(uniform.pl).toBe(ML_J_MAX);
    const halves = toMask(Array.from({ length: MRF_N }, (_, i) => (i % 4 < 2 ? 1 : -1)));
    expect(localSums([halves]).every((v) => v >= 0)).toBe(true);
    const split = fit([halves]);
    expect(split.pl).toBe(ML_J_MAX);
    expect(split.ml).toBeLessThan(ML_J_MAX);
    expect(partition(split.ml).mean).toBeCloseTo(pairSums()[halves], 6);
  });

  it("datasets are reproducible and their mean agreement matches the model's expectation", () => {
    expect(dataset(0.5, 100, 7)).toEqual(dataset(0.5, 100, 7));
    for (const J of ML_J_TRUES) {
      const { mean, variance } = partition(J);
      const m = meanAgreement(dataset(J, ML_SIZES[3], 0));
      expect(Math.abs(m - mean)).toBeLessThan(4 * Math.sqrt(variance / ML_SIZES[3]));
    }
  });

  it("the recorded table matches a fresh computation", () => {
    for (const rec of LEARN_MRF_RECORDED) {
      const r = learnRow(rec.jTrue, rec.n);
      for (const key of ["mlMean", "mlSd", "mlRmse", "plMean", "plSd", "plRmse"] as const) expect(r[key]).toBeCloseTo(rec[key], 4);
      expect(r.mlCapped).toBe(rec.mlCapped);
      expect(r.plCapped).toBe(rec.plCapped);
      expect(r.mlCloser).toBeCloseTo(rec.mlCloser, 6);
    }
  }, 300000);
});
