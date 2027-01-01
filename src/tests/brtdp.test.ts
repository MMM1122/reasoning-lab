import { describe, expect, it } from "vitest";
import { brtdp, brtdpLowerBound, brtdpRows, gapShares, BRTDP_GAP } from "@/lib/algorithms/brtdp";
import { laoSetGrids } from "@/lib/algorithms/lao";
import { rtdpInitValues, rtdpOptimal, rtdpStates } from "@/lib/algorithms/rtdp";
import { BRTDP_RECORDED } from "@/labs/mdp/BrtdpLab";

describe("Bounded RTDP", () => {
  it("gapShares weights successors by probability times gap", () => {
    const { w, total, share } = gapShares([0.8, 0.1, 0.1], [0.1, 2, 0.5]);
    expect(w.map((x) => +x.toFixed(10))).toEqual([0.08, 0.2, 0.05]);
    expect(total).toBeCloseTo(0.33, 10);
    expect(share.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    expect(gapShares([0.5, 0.5], [0, 0]).share).toEqual([0, 0]);
  });

  it("starts from a true lower and upper bound and keeps V* between them at every trial", () => {
    for (const [set, p] of [["room", 0], ["near", 2], ["far", 4]] as const) {
      const g = laoSetGrids(set, 10)[set === "room" ? 0 : p];
      const vs = rtdpOptimal(g.m);
      const lo = brtdpLowerBound(g.m);
      for (const init of ["distance", "loose"] as const) {
        const up = rtdpInitValues(g.m, init);
        for (const [r, c] of rtdpStates(g.m)) {
          expect(lo[r][c]).toBeLessThanOrEqual(vs[r][c] + 1e-9);
          expect(up[r][c]).toBeGreaterThanOrEqual(vs[r][c] - 1e-9);
        }
        const run = brtdp(g, init, 3, 10, { keepTrials: true });
        expect(run.certified).toBe(true);
        for (const [r, c] of rtdpStates(g.m)) {
          expect(run.VL[r][c]).toBeLessThanOrEqual(vs[r][c] + 1e-9);
          expect(run.VU[r][c]).toBeGreaterThanOrEqual(vs[r][c] - 1e-9);
        }
        for (let i = 1; i < run.upperTrace.length; i++) {
          expect(run.upperTrace[i]).toBeLessThanOrEqual(run.upperTrace[i - 1] + 1e-12);
          expect(run.lowerTrace[i]).toBeGreaterThanOrEqual(run.lowerTrace[i - 1] - 1e-12);
        }
        const [sr, sc] = g.start;
        expect(run.VU[sr][sc] - run.VL[sr][sc]).toBeLessThanOrEqual(BRTDP_GAP);
        expect(Math.abs(run.VU[sr][sc] - vs[sr][sc])).toBeLessThanOrEqual(BRTDP_GAP);
        expect(run.backups).toBe(2 * run.cells.length);
        expect(run.trials[run.trials.length - 1].backups).toBe(run.backups);
      }
    }
  }, 120000);

  it("is reproducible for a seed", () => {
    const g = laoSetGrids("near", 10)[1];
    const a = brtdp(g, "distance", 11, 10);
    const b = brtdp(g, "distance", 11, 10);
    expect(a.cells).toEqual(b.cells);
    expect(a.backups).toBe(b.backups);
  });

  it("matches the recorded table", () => {
    expect(brtdpRows()).toEqual(BRTDP_RECORDED);
  }, 300000);
});
