import { describe, expect, it } from "vitest";
import { localHistogram, rmEstimate, rmFit, rmGradient, rmObjective, rmRow } from "@/lib/algorithms/ratioMatching";
import { cdData, cdSeed, runCd, CD_BLOCKS } from "@/lib/algorithms/contrastive";
import { localSums, ML_J_MAX } from "@/lib/algorithms/learnMrf";
import { pairSums } from "@/lib/algorithms/mrf";
import { RM_RECORDED } from "@/labs/bayesian/RatioMatchingLab";

/** P(x)/P(x with pixel d flipped) from the agreement sums directly */
const ratio = (x: number, d: number, J: number) => Math.exp(J * (pairSums()[x] - pairSums()[x ^ (1 << d)]));

describe("ratio matching for the grid's coupling", () => {
  it("each term is g(u)² with u the probability ratio against the one-pixel flip", () => {
    const J = 0.37;
    for (const x of [0, 0x1234, 0xbeef, CD_BLOCKS[2]]) {
      const v = localSums([x]);
      let direct = 0;
      for (let d = 0; d < 16; d++) direct += (1 / (1 + ratio(x, d, J))) ** 2;
      expect(rmObjective(J, v, 1)).toBeCloseTo(direct, 12);
    }
  });

  it("the local sums count each neighbouring pair twice, and the histogram adds up", () => {
    for (const x of [0, 0x0f0f, 0xa5a5, CD_BLOCKS[0]]) expect(localSums([x]).reduce((a, v) => a + v, 0)).toBe(2 * pairSums()[x]);
    const images = cdData("noisyBlocks", 20, 2);
    const h = localHistogram(images);
    expect(h.reduce((a, c) => a + c, 0)).toBe(16 * images.length);
    expect(h[0] + h[8]).toBeLessThanOrEqual(4 * images.length); // only the 4 inner pixels can reach |v| = 4
  });

  it("the gradient is the derivative of the objective, and is zero at a finite estimate", () => {
    const images = cdData("grid", 20, 4);
    const v = localSums(images);
    for (const J of [0.1, 0.5, 0.9]) expect(rmGradient(J, v, 20)).toBeCloseTo((rmObjective(J + 1e-6, v, 20) - rmObjective(J - 1e-6, v, 20)) / 2e-6, 5);
    const J = rmEstimate(v, 20);
    expect(J).toBeLessThan(ML_J_MAX);
    expect(Math.abs(rmGradient(J, v, 20))).toBeLessThan(1e-6);
    for (const dJ of [-0.05, 0.05]) expect(rmObjective(J + dJ, v, 20)).toBeGreaterThan(rmObjective(J, v, 20));
  });

  it("with no disagreeing pixel both local estimators run to the cap, while maximum likelihood stays finite", () => {
    const images = cdData("blocks", 20, 0);
    expect(localSums(images).every((v) => v >= 0)).toBe(true);
    const f = rmFit(images);
    expect(f.pl).toBe(ML_J_MAX);
    expect(f.rm).toBe(ML_J_MAX);
    expect(f.ml).toBeLessThan(1);
  });

  it("at J = 0 every term is ¼, whatever the image", () => {
    const v = localSums([0, 0xffff, 0x5a5a]);
    expect(rmObjective(0, v, 3)).toBeCloseTo(4, 12);
  });

  it("CD-1 follows pseudo-likelihood set by set on noisy blocks, not maximum likelihood", () => {
    for (let d = 0; d < 4; d++) {
      const images = cdData("noisyBlocks", 100, d);
      const f = rmFit(images);
      const cd1 = runCd(images, "cd1", cdSeed("cd1", "noisyBlocks", 100, d)).estimate;
      expect(Math.abs(cd1 - f.pl)).toBeLessThan(0.03);
      expect(Math.abs(cd1 - f.pl)).toBeLessThan(Math.abs(cd1 - f.ml) / 3);
    }
  }, 60000);

  it("the recorded comparison table matches a fresh computation", () => {
    for (const rec of RM_RECORDED) {
      const r = rmRow(rec.source, rec.n);
      for (const key of ["ml", "pl", "rm"] as const) for (let i = 0; i < 2; i++) expect(r[key][i]).toBeCloseTo(rec[key][i], 4);
      expect(r.plFromMl).toBeCloseTo(rec.plFromMl, 4);
      expect(r.rmFromMl).toBeCloseTo(rec.rmFromMl, 4);
      expect([r.plCapped, r.rmCapped]).toEqual([rec.plCapped, rec.rmCapped]);
    }
  }, 120000);
});
