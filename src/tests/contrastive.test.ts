import { describe, expect, it } from "vitest";
import { cdData, cdRow, cdSeed, gibbsSweep, oneColourShare, runCd, CD_BLOCKS, CD_RATE, CD_STEPS } from "@/lib/algorithms/contrastive";
import { meanAgreement, mlEstimate, partition, agreementCounts } from "@/lib/algorithms/learnMrf";
import { pairSums, toSpins, toMask, MRF_STATES } from "@/lib/algorithms/mrf";
import { mulberry32 } from "@/lib/random/rng";
import { CD1_LONG_RUN, CD_RECORDED } from "@/labs/bayesian/ContrastiveLab";

describe("contrastive divergence for the grid's coupling", () => {
  it("the two-block images agree on 16 pairs, and the noisy source flips about a tenth of the pixels", () => {
    for (const b of CD_BLOCKS) expect(pairSums()[b]).toBe(16);
    expect(new Set(CD_BLOCKS).size).toBe(4);
    const clean = cdData("blocks", 100, 0);
    expect(clean.every((m) => CD_BLOCKS.includes(m))).toBe(true);
    const noisy = cdData("noisyBlocks", 100, 0);
    let flipped = 0;
    for (const m of noisy) flipped += Math.min(...CD_BLOCKS.map((b) => { let x = (m ^ b) & (MRF_STATES - 1); let c = 0; while (x) { c += x & 1; x >>= 1; } return c; }));
    expect(flipped / (16 * noisy.length)).toBeGreaterThan(0.06);
    expect(flipped / (16 * noisy.length)).toBeLessThan(0.14);
  });

  it("a Gibbs sweep at J = 0 sets each pixel by a fair coin, and at a huge J copies the neighbours' majority", () => {
    const rng = mulberry32(5);
    let ones = 0;
    for (let k = 0; k < 400; k++) {
      const x = toSpins(0);
      gibbsSweep(x, 0, rng);
      ones += x.filter((v) => v > 0).length;
    }
    expect(ones / 6400).toBeGreaterThan(0.47);
    expect(ones / 6400).toBeLessThan(0.53);
    const x = toSpins(0xffff ^ 1); // one pixel at −1 in an otherwise +1 image
    gibbsSweep(x, 50, mulberry32(1));
    expect(toMask(x)).toBe(0xffff);
  });

  it("the exact-gradient run reaches the maximum-likelihood J, whose expected agreement matches the data", () => {
    const images = cdData("noisyBlocks", 20, 3);
    const sBar = meanAgreement(images);
    const ml = mlEstimate(sBar);
    expect(partition(ml).mean).toBeCloseTo(sBar, 6);
    const run = runCd(images, "exact", 1);
    expect(run.path).toHaveLength(CD_STEPS + 1);
    expect(run.path[1]).toBeCloseTo(CD_RATE * (sBar - partition(0).mean), 12);
    expect(run.path[CD_STEPS]).toBeCloseTo(ml, 4);
    expect(run.estimate).toBeCloseTo(ml, 3);
  });

  it("the one-colour share is the probability of the two all-one-colour images", () => {
    expect(agreementCounts()[48]).toBe(2);
    const J = 0.7;
    const { logZ } = partition(J);
    expect(oneColourShare(J)).toBeCloseTo((2 * Math.exp(24 * J)) / Math.exp(logZ), 12);
    expect(oneColourShare(0)).toBeCloseTo(2 / MRF_STATES, 15);
  });

  it("runs are reproducible and the first CD-1 step uses the one-sweep samples", () => {
    const images = cdData("grid", 20, 1);
    expect(runCd(images, "cd1", 42)).toEqual(runCd(images, "cd1", 42));
    // at J = 0 one sweep makes independent fair coins whatever the start, so the first gradient is S̄ − (mean S of 20 random images)
    const run = runCd(images, "cd1", 42, 1);
    const rng = mulberry32(42);
    let s = 0;
    for (const m of images) {
      const x = toSpins(m);
      gibbsSweep(x, 0, rng);
      s += pairSums()[toMask(x)];
    }
    expect(run.grads[0]).toBeCloseTo(meanAgreement(images) - s / images.length, 12);
  });

  it("on clean two-block images CD-1 overshoots maximum likelihood while CD-10 and PCD do not", () => {
    const images = cdData("blocks", 20, 0);
    const ml = mlEstimate(meanAgreement(images));
    expect(runCd(images, "cd1", 7).estimate).toBeGreaterThan(ml + 1);
    expect(Math.abs(runCd(images, "cd10", 8).estimate - ml)).toBeLessThan(0.03);
    expect(Math.abs(runCd(images, "pcd", 9).estimate - ml)).toBeLessThan(0.03);
  });

  it("CD-1 on clean block images is still rising after thousands of steps, while on noisy blocks it settles", () => {
    const run = runCd(cdData("blocks", 20, 0), "cd1", cdSeed("cd1", "blocks", 20, 0), 3000);
    for (const [step, J] of CD1_LONG_RUN) expect(run.path[step]).toBeCloseTo(J, 3);
    const noisy = runCd(cdData("noisyBlocks", 20, 0), "cd1", cdSeed("cd1", "noisyBlocks", 20, 0), 2000);
    expect(Math.abs(noisy.path[2000] - noisy.path[500])).toBeLessThan(0.1);
  }, 120000);

  it("the recorded comparison table matches a fresh computation", () => {
    for (const rec of CD_RECORDED) {
      const r = cdRow(rec.source, rec.n);
      expect(r.sBar).toBeCloseTo(rec.sBar, 3);
      for (const key of ["ml", "cd1", "cd10", "pcd"] as const) for (let i = 0; i < 2; i++) expect(r[key][i]).toBeCloseTo(rec[key][i], 4);
      for (let i = 0; i < 3; i++) expect(r.fromMl[i]).toBeCloseTo(rec.fromMl[i], 4);
      for (let i = 0; i < 2; i++) expect(r.oneColour[i] / rec.oneColour[i]).toBeCloseTo(1, 3);
    }
  }, 300000);
});
