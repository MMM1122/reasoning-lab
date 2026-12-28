import { describe, expect, it } from "vitest";
import { approxRow, elbo, loopyBp, marginalGap, meanField, meanFieldUpdate, MF_MAX_SWEEPS } from "@/lib/algorithms/meanField";
import { exactPosterior, logScore, noisyImage, toSpins, MRF_H_FIELD, MRF_JS, MRF_N, MRF_NEIGHBOURS, MRF_STATES } from "@/lib/algorithms/mrf";
import { APPROX_RECORDED } from "@/labs/bayesian/MeanFieldLab";

describe("mean field and loopy belief propagation on the pixel grid", () => {
  it("with J = 0 both are exact after one sweep: each pixel's posterior given its own observation", () => {
    const { observed } = noisyImage(4);
    const ex = exactPosterior(observed, 0);
    const mf = meanField(observed, 0);
    const bp = loopyBp(observed, 0);
    expect(mf.converged).toBe(1);
    expect(bp.converged).toBe(1);
    for (let i = 0; i < MRF_N; i++) {
      expect(mf.marginals[1][i]).toBeCloseTo(ex.marginals[i], 12);
      expect(bp.marginals[1][i]).toBeCloseTo(ex.marginals[i], 12);
      expect(ex.marginals[i]).toBeCloseTo((observed >> i) & 1 ? 0.8 : 0.2, 12);
    }
  });

  it("the update rule is the pixel conditional with neighbours replaced by their means, and mean field ends at a fixed point", () => {
    expect(meanFieldUpdate([1, 1, 1, -1], -1, 0.5)).toBeCloseTo(1 / (1 + Math.exp(-2 * (0.5 * 2 - MRF_H_FIELD))), 12);
    expect(meanFieldUpdate([0.6, 0.6, -0.2], -1, 0.5, 0.5 * Math.log(4))).toBeCloseTo(0.4046, 4);
    for (const J of [0.5, 1.5]) {
      const { observed } = noisyImage(2);
      const mf = meanField(observed, J);
      expect(mf.converged).not.toBeNull();
      const q = mf.marginals[mf.marginals.length - 1];
      const m = q.map((p) => 2 * p - 1);
      const ys = toSpins(observed);
      for (let i = 0; i < MRF_N; i++) expect(meanFieldUpdate(MRF_NEIGHBOURS[i].map((j) => m[j]), ys[i], J)).toBeCloseTo(q[i], 5);
    }
  });

  it("the bound equals the expected log score under the product plus its entropy, computed over all 65,536 images", () => {
    const { observed } = noisyImage(7);
    const J = 0.75;
    const m = Array.from({ length: MRF_N }, (_, i) => Math.sin(i + 1) * 0.9);
    let expected = 0;
    for (let s = 0; s < MRF_STATES; s++) {
      let q = 1;
      for (let i = 0; i < MRF_N; i++) q *= (s >> i) & 1 ? (1 + m[i]) / 2 : (1 - m[i]) / 2;
      expected += q * logScore(s, observed, J);
    }
    const ent = m.reduce((a, v) => {
      const p = (1 + v) / 2;
      return a - p * Math.log(p) - (1 - p) * Math.log(1 - p);
    }, 0);
    expect(elbo(m, observed, J)).toBeCloseTo(expected + ent, 9);
  });

  it("the bound never exceeds ln Z and never falls from one sweep to the next", () => {
    for (const J of [0.25, 0.5, 1, 2])
      for (let k = 0; k < 12; k++) {
        const { observed } = noisyImage(k);
        const { logZ } = exactPosterior(observed, J);
        const mf = meanField(observed, J);
        for (let s = 0; s < mf.elbo.length; s++) {
          expect(mf.elbo[s]).toBeLessThanOrEqual(logZ + 1e-9);
          if (s > 0) expect(mf.elbo[s]).toBeGreaterThanOrEqual(mf.elbo[s - 1] - 1e-12);
        }
      }
  });

  it("loopy BP at convergence satisfies its own message equations and is close to exact at weak coupling", () => {
    const { observed } = noisyImage(0);
    const ex = exactPosterior(observed, 0.25);
    const bp = loopyBp(observed, 0.25);
    expect(bp.converged).not.toBeNull();
    expect(marginalGap(bp.marginals[bp.marginals.length - 1], ex.marginals)).toBeLessThan(0.002);
    // one more round from the reported fixed point changes nothing: rerunning with one more round gives the same beliefs
    const longer = loopyBp(observed, 0.25, bp.converged! + 5);
    for (let i = 0; i < MRF_N; i++) expect(longer.marginals[longer.marginals.length - 1][i]).toBeCloseTo(bp.marginals[bp.marginals.length - 1][i], 5);
  });

  it("at strong coupling loopy BP can fail to settle and mean field can commit to the wrong mode", () => {
    const two = noisyImage(1).observed;
    const bp = loopyBp(two, 1.5);
    expect(bp.converged).toBeNull();
    expect(bp.marginals).toHaveLength(MF_MAX_SWEEPS + 1);
    const eleven = noisyImage(10).observed;
    const ex = exactPosterior(eleven, 2);
    const mf = meanField(eleven, 2);
    expect(mf.converged).not.toBeNull();
    expect(marginalGap(mf.marginals[mf.marginals.length - 1], ex.marginals)).toBeGreaterThan(0.45);
    const bp11 = loopyBp(eleven, 2);
    expect(marginalGap(bp11.marginals[bp11.marginals.length - 1], ex.marginals)).toBeLessThan(0.01);
  });

  it("the recorded comparison table matches a fresh computation", () => {
    for (const rec of APPROX_RECORDED) {
      expect(MRF_JS).toContain(rec.J);
      const r = approxRow(rec.J);
      for (const key of ["mfGap", "bpGap", "gibbsGap"] as const) expect(r[key]).toBeCloseTo(rec[key], 4);
      for (const key of ["mfErrors", "bpErrors", "gibbsErrors", "exactErrors", "mfSweeps", "bpConverged", "bpRounds", "boundGap", "mfWorst", "bpWorst"] as const) expect(r[key]).toBeCloseTo(rec[key], 3);
      expect(r.boundGap).toBeGreaterThanOrEqual(-1e-9);
    }
  }, 300000);
});
