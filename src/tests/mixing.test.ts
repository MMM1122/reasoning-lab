import { describe, expect, it } from "vitest";
import { eigenvalues, FAMILIES, lazyMatrix, mixRow, mixRun, MIX_SIZES, spectralGap, stationaryOf, tv } from "@/lib/algorithms/mixing";
import { MIX_RECORDED } from "@/labs/bayesian/MixingLab";

describe("mixing of lazy random walks", () => {
  it("transition rows sum to 1 and the degree-proportional distribution is stationary", () => {
    for (const f of FAMILIES)
      for (const n of [3, 6, 11]) {
        const P = lazyMatrix(f, n);
        P.forEach((row) => expect(row.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12));
        const pi = stationaryOf(f, n);
        const next = pi.map((_, j) => pi.reduce((s, p, i) => s + p * P[i][j], 0));
        next.forEach((v, j) => expect(v).toBeCloseTo(pi[j], 12));
      }
  });
  it("the computed spectral gaps match the closed forms", () => {
    for (const n of [4, 9, 16]) {
      expect(spectralGap("path", n)).toBeCloseTo((1 - Math.cos(Math.PI / (n - 1))) / 2, 10);
      expect(spectralGap("cycle", n)).toBeCloseTo((1 - Math.cos((2 * Math.PI) / n)) / 2, 10);
      expect(spectralGap("complete", n)).toBeCloseTo(n / (2 * (n - 1)), 10);
    }
  });
  it("all eigenvalues of a lazy walk lie in [0, 1] with the top one equal to 1", () => {
    const ev = eigenvalues(lazyMatrix("cycle", 8), stationaryOf("cycle", 8));
    expect(ev[0]).toBeCloseTo(1, 10);
    expect(Math.min(...ev)).toBeGreaterThan(-1e-10);
  });
  it("the worst-start distance never increases and starts at 1 − π of the start", () => {
    const r = mixRun("path", 10, 400, 400);
    for (let t = 1; t < r.distance.length; t++) expect(r.distance[t]).toBeLessThanOrEqual(r.distance[t - 1] + 1e-12);
    const pi = stationaryOf("path", 10);
    expect(r.distance[0]).toBeCloseTo(1 - Math.min(...pi), 12);
    expect(r.dists[3].reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    expect(tv(r.dists[r.tMix!], pi)).toBeLessThanOrEqual(0.25);
  });
  it("on a path the worst start is an end", () => {
    const r = mixRun("path", 12, 50, 50);
    expect(r.worst.slice(1).every((w) => w === 0 || w === 11)).toBe(true);
  });
  it("the standard bounds hold in every row, and mixing scales like n² on paths and cycles", () => {
    for (const r of MIX_RECORDED) {
      expect(r.tMix).toBeGreaterThanOrEqual(Math.floor(r.lower));
      expect(r.tMix).toBeLessThanOrEqual(Math.ceil(r.upper));
    }
    for (const f of ["path", "cycle"] as const) {
      const a = MIX_RECORDED.find((r) => r.family === f && r.n === 16)!.tMix,
        b = MIX_RECORDED.find((r) => r.family === f && r.n === 32)!.tMix;
      expect(b / a).toBeGreaterThan(3.5);
      expect(b / a).toBeLessThan(4.5);
    }
  });
  it("the recorded table is what the procedures produce", () => {
    expect(FAMILIES.flatMap((f) => MIX_SIZES.map((n) => mixRow(f, n)))).toEqual(MIX_RECORDED);
  }, 60000);
});
