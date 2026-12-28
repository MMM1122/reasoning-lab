import { describe, expect, it } from "vitest";
import { agreement, exactPosterior, gibbs, icm, logScore, mrfRow, noisyImage, pairSums, pixelConditional, pixelErrors, samplePrior, thresholdImage, toMask, toSpins, MRF_EDGES, MRF_H_FIELD, MRF_N, MRF_NEIGHBOURS, MRF_STATES, MRF_EPS } from "@/lib/algorithms/mrf";
import { mulberry32 } from "@/lib/random/rng";
import { MRF_RECORDED } from "@/labs/bayesian/MrfLab";

/** Brute-force score straight from the factor definitions. */
const directScore = (x: number[], y: number[], J: number) => MRF_EDGES.reduce((a, [i, j]) => a + J * x[i] * x[j], 0) + x.reduce((a, v, i) => a + MRF_H_FIELD * v * y[i], 0);

describe("Markov network image denoising", () => {
  it("the grid: 24 neighbouring pairs, 2–4 neighbours each, and h is the noise's log-likelihood ratio", () => {
    expect(MRF_EDGES).toHaveLength(24);
    expect(MRF_NEIGHBOURS.map((n) => n.length).sort()).toEqual([2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4]);
    expect(Math.exp(2 * MRF_H_FIELD)).toBeCloseTo((1 - MRF_EPS) / MRF_EPS, 12);
    for (const m of [0, 1, 0xffff, 0x1234]) expect(toMask(toSpins(m))).toBe(m);
  });

  it("scores agree with the factor definitions", () => {
    const rng = mulberry32(3);
    for (let n = 0; n < 50; n++) {
      const s = Math.floor(rng() * MRF_STATES);
      const y = Math.floor(rng() * MRF_STATES);
      expect(logScore(s, y, 0.7)).toBeCloseTo(directScore(toSpins(s), toSpins(y), 0.7), 10);
      expect(agreement(s, y)).toBe(toSpins(s).reduce((a, v, i) => a + v * toSpins(y)[i], 0));
    }
    expect(pairSums()[0]).toBe(24);
    expect(pairSums()[0xffff]).toBe(24);
  });

  it("exact inference: marginals and the most likely image match a direct sum, and J = 0 keeps pixels independent", () => {
    const y = 0b1011001110001101;
    const J = 0.8;
    const ex = exactPosterior(y, J);
    let z = 0;
    const on = new Array<number>(MRF_N).fill(0);
    let best = -Infinity;
    let map = -1;
    for (let s = 0; s < MRF_STATES; s++) {
      const l = directScore(toSpins(s), toSpins(y), J);
      if (l > best + 1e-12) {
        best = l;
        map = s;
      }
      const w = Math.exp(l);
      z += w;
      for (let i = 0; i < MRF_N; i++) if ((s >> i) & 1) on[i] += w;
    }
    expect(ex.logZ).toBeCloseTo(Math.log(z), 8);
    ex.marginals.forEach((p, i) => expect(p).toBeCloseTo(on[i] / z, 10));
    expect(ex.map).toBe(map);
    const ind = exactPosterior(y, 0);
    ind.marginals.forEach((p, i) => expect(p).toBeCloseTo((y >> i) & 1 ? 1 - MRF_EPS : MRF_EPS, 10));
    expect(ind.logZ).toBeCloseTo(MRF_N * Math.log(2 * Math.cosh(MRF_H_FIELD)), 10);
  });

  it("the local conditional equals the ratio of the full joint with the pixel set each way", () => {
    const y = 0x0f0f;
    const s = 0x3c5a;
    const J = 0.6;
    for (let i = 0; i < MRF_N; i++) {
      const up = s | (1 << i);
      const down = s & ~(1 << i);
      const want = 1 / (1 + Math.exp(logScore(down, y, J) - logScore(up, y, J)));
      const sum = MRF_NEIGHBOURS[i].reduce((a, j) => a + toSpins(s)[j], 0);
      expect(pixelConditional(sum, toSpins(y)[i], J)).toBeCloseTo(want, 12);
    }
  });

  it("prior draws are exact: the share of all-equal images matches the prior's weight", () => {
    const J = 0.5;
    let w = 0;
    let z = 0;
    for (let s = 0; s < MRF_STATES; s++) {
      const e = Math.exp(J * pairSums()[s]);
      z += e;
      if (s === 0 || s === 0xffff) w += e;
    }
    const rng = mulberry32(11);
    const n = 20000;
    let hit = 0;
    for (let k = 0; k < n; k++) {
      const s = samplePrior(rng(), J);
      if (s === 0 || s === 0xffff) hit++;
    }
    const p = w / z;
    expect(Math.abs(hit / n - p)).toBeLessThan(4 * Math.sqrt((p * (1 - p)) / n));
    const im = noisyImage(0);
    expect(im).toEqual(noisyImage(0));
  });

  it("ICM never lowers the score and stops at a local optimum; Gibbs converges to the exact marginals at weak coupling", () => {
    for (let k = 0; k < 20; k++) {
      const { observed } = noisyImage(k);
      const r = icm(observed, 0.5);
      expect(logScore(r.image, observed, 0.5)).toBeGreaterThanOrEqual(logScore(observed, observed, 0.5) - 1e-12);
      for (let i = 0; i < MRF_N; i++) expect(logScore(r.image ^ (1 << i), observed, 0.5)).toBeLessThanOrEqual(logScore(r.image, observed, 0.5) + 1e-12);
    }
    const { observed } = noisyImage(3);
    const ex = exactPosterior(observed, 0.3);
    const g = gibbs(observed, 0.3, 99, 20000, 100);
    g.forEach((p, i) => expect(Math.abs(p - ex.marginals[i])).toBeLessThan(0.03));
    expect(thresholdImage([0.6, 0.4, 0.5, ...new Array(13).fill(0.1)], 0b100)).toBe(0b101);
    expect(pixelErrors(0b1011, 0b0110)).toBe(3);
  });

  it("recorded table matches a recomputation", () => {
    for (const want of MRF_RECORDED) {
      const r = mrfRow(want.J);
      for (const k of ["observed", "icm", "gibbs", "marginal", "map"] as const) expect(+r[k].toFixed(3)).toBe(want[k]);
      expect(+r.gibbsGap.toFixed(4)).toBe(want.gibbsGap);
    }
  }, 300000);
});
