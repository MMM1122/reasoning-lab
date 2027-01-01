import { describe, expect, it } from "vitest";
import { learnProfile, monData, monitoredStop, monPolicy, monRows, monRun, mstLength, oracleStop, stalledAt, stateAt, tourLength, twoOpt, MON_CHUNK, MON_COSTS, MON_MIN_COUNT, MON_STATES, MON_STEPS, type Pt } from "@/lib/algorithms/anytimeMonitor";
import { MON_FRESH, MON_RECORDED } from "@/labs/meta-reasoning/AnytimeMonitorLab";

describe("monitoring an anytime algorithm", () => {
  it("2-opt never lengthens a tour and ends where no move helps; the spanning tree is below every tour", () => {
    const pts: Pt[] = [[0, 0], [1, 1], [1, 0], [0, 1], [0.5, 0.2], [0.3, 0.8]];
    const start = [0, 1, 2, 3, 4, 5];
    const { tour } = twoOpt(pts, start);
    expect(tourLength(pts, tour)).toBeLessThanOrEqual(tourLength(pts, start));
    expect(twoOpt(pts, tour).tour).toEqual(tour);
    expect([...tour].sort()).toEqual(start);
    // a unit square: MST 3, best tour 4
    const sq: Pt[] = [[0, 0], [1, 0], [1, 1], [0, 1]];
    expect(mstLength(sq)).toBeCloseTo(3, 12);
    expect(tourLength(sq, twoOpt(sq, [0, 2, 1, 3]).tour)).toBeCloseTo(4, 12);
  });

  it("a run's best length never rises, matches its tour, and stays above the spanning-tree bound", () => {
    const r = monRun(3);
    expect(r.best).toHaveLength(MON_STEPS);
    const mst = mstLength(r.pts);
    for (let t = 0; t < MON_STEPS; t++) {
      if (t > 0) expect(r.best[t]).toBeLessThanOrEqual(r.best[t - 1]);
      expect(tourLength(r.pts, r.tours[t])).toBeCloseTo(r.best[t], 9);
      expect(r.best[t]).toBeGreaterThan(mst);
    }
    expect(r.restarts[MON_STEPS - 1]).toBeGreaterThan(1);
    expect(MON_CHUNK * MON_STEPS).toBe(12000);
    const d = { best: [5, 4, 4, 4, 4, 4, 4, 3], mst: 2 };
    expect([0, 1, 2, 6, 7].map((t) => stalledAt(d, t))).toEqual([0, 0, 1, 4, 0]);
  });

  it("the monitor stops exactly where its policy says, and the policy's gain is the backward expectation", () => {
    const { train, test } = monData();
    for (const k of MON_STATES) {
      const p = learnProfile(train, k);
      const pol = monPolicy(p, 0.01);
      for (const r of test.slice(0, 30)) {
        const s = monitoredStop(pol, r);
        for (let t = 1; t < s; t++) expect(pol.stop[t - 1][stateAt(k, r, t - 1)]).toBe(false);
        if (s < MON_STEPS) expect(pol.stop[s - 1][stateAt(k, r, s - 1)]).toBe(true);
      }
      // a well-visited cell stops exactly when the expected fall does not pay for the step
      for (let t = 0; t < MON_STEPS - 1; t++)
        for (let s = 0; s < p.counts[t].length; s++) {
          const n = p.counts[t][s].reduce((a, b) => a + b, 0);
          if (n < MON_MIN_COUNT) continue;
          let go = -0.01;
          p.counts[t][s].forEach((m, s2) => {
            if (m) go += (m / n) * (p.drop[t][s][s2] / m + pol.gain[t + 1][s2]);
          });
          expect(pol.stop[t][s]).toBe(go <= 0);
        }
    }
  }, 120000);

  it("hindsight is never beaten, and the fixed time minimises the training mean", () => {
    const { train, test } = monData();
    for (const c of MON_COSTS) {
      const pol = monPolicy(learnProfile(train, "both"), c);
      const mean = (t: number) => train.reduce((a, r) => a + r.best[t - 1], 0) / train.length + c * t;
      for (let t = 1; t <= MON_STEPS; t++) expect(mean(pol.fixed)).toBeLessThanOrEqual(mean(t) + 1e-12);
      for (const r of test.slice(0, 100)) {
        const o = oracleStop(r.best, c);
        const m = monitoredStop(pol, r);
        expect(r.best[o - 1] + c * o).toBeLessThanOrEqual(r.best[m - 1] + c * m + 1e-12);
      }
    }
  }, 120000);

  it("the recorded tables are recomputed exactly, and their claims hold", () => {
    expect(monRows()).toEqual(MON_RECORDED);
    expect(monRows("fresh")).toEqual(MON_FRESH);
    for (const rows of [MON_RECORDED, MON_FRESH]) {
      const at = (c: number, r: string) => rows.find((x) => x.cost === c && x.rule === r)!.total;
      const closed = (c: number, r: string) => (at(c, "fixed") - at(c, r)) / (at(c, "fixed") - at(c, "oracle"));
      for (const r of MON_STATES) expect(Math.abs(at(0.001, r) - at(0.001, "fixed"))).toBeLessThan(0.004);
      for (const c of [0.01, 0.03]) {
        expect(closed(c, "both")).toBeGreaterThan(0.4);
        expect(closed(c, "both")).toBeLessThan(0.7);
        expect(closed(c, "both")).toBeGreaterThan(closed(c, "length"));
      }
    }
    // the single-run loss quoted on the page: test run 6 at c = 0.01
    const { test } = monData();
    const pol = monPolicy(learnProfile(monData().train, "both"), 0.01);
    const r = test[5];
    const m = monitoredStop(pol, r);
    expect(m).toBe(9);
    expect(oracleStop(r.best, 0.01)).toBe(15);
    expect(r.best[m - 1] + 0.01 * m - (r.best[pol.fixed - 1] + 0.01 * pol.fixed)).toBeCloseTo(0.358, 3);
  }, 120000);
});
