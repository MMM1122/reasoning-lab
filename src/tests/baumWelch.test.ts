import { describe, expect, it } from "vitest";
import { machineHMM } from "@/lib/algorithms/hmm";
import { aligned, baumWelch, bwObs, bwRow, eStep, mStep, sampleHmm, startHmm, BW_LENGTHS, BW_STARTS, TRUE_HMM } from "@/lib/algorithms/baumWelch";
import { BW_RECORDED } from "@/labs/bayesian/BaumWelchLab";

describe("Baum–Welch", () => {
  it("the likelihood, γ and the expected transitions match brute force over every hidden path", () => {
    const obs = sampleHmm(TRUE_HMM, 8, 5).obs;
    let total = 0;
    const marg = Array.from({ length: 8 }, () => [0, 0]);
    const trans = [
      [0, 0],
      [0, 0],
    ];
    for (let m = 0; m < 1 << 8; m++) {
      const path = Array.from({ length: 8 }, (_, t) => (m >> t) & 1);
      let p = TRUE_HMM.prior[path[0]] * TRUE_HMM.emit[path[0]][obs[0]];
      for (let t = 1; t < 8; t++) p *= TRUE_HMM.trans[path[t - 1]][path[t]] * TRUE_HMM.emit[path[t]][obs[t]];
      total += p;
      path.forEach((st, t) => (marg[t][st] += p));
      for (let t = 1; t < 8; t++) trans[path[t - 1]][path[t]] += p;
    }
    const e = eStep(TRUE_HMM, obs);
    expect(e.logLik).toBeCloseTo(Math.log(total), 12);
    e.gamma.forEach((g, t) => g.forEach((x, i) => expect(x).toBeCloseTo(marg[t][i] / total, 12)));
    e.transCounts.forEach((row, i) => row.forEach((x, j) => expect(x).toBeCloseTo(trans[i][j] / total, 12)));
  });

  it("expected counts add up and the M step makes every row a distribution", () => {
    const obs = bwObs(200);
    const e = eStep(startHmm("random2"), obs);
    const trans = e.transCounts.flat().reduce((a, b) => a + b, 0);
    const emit = e.emitCounts.flat().reduce((a, b) => a + b, 0);
    expect(trans).toBeCloseTo(199, 9);
    expect(emit).toBeCloseTo(200, 9);
    const fails = obs.filter((o) => o === 1).length;
    expect(e.emitCounts[0][1] + e.emitCounts[1][1]).toBeCloseTo(fails, 9);
    const h = mStep(startHmm("random2"), e);
    for (const row of [...h.trans, ...h.emit, h.prior]) expect(row.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
  });

  it("the log-likelihood never decreases, from every start and length", () => {
    for (const T of BW_LENGTHS)
      for (const s of BW_STARTS) {
        const its = baumWelch(startHmm(s), bwObs(T), 1e-8, 300);
        for (let k = 1; k < its.length; k++) expect(its[k].logLik).toBeGreaterThanOrEqual(its[k - 1].logLik - 1e-9);
      }
  }, 60000);

  it("identical states are a fixed point and swapped labels are recognised", () => {
    const its = baumWelch(startHmm("identical"), bwObs(200));
    const h = its[its.length - 1].hmm;
    expect(h.emit[0][1]).toBeCloseTo(h.emit[1][1], 12);
    expect(aligned(machineHMM(0.8, 0.9, 0.6, 0.1, 0.5)).swapped).toBe(true);
    expect(aligned(TRUE_HMM)).toEqual({ stayWorking: 0.9, stayFaulty: 0.8, failIfWorking: 0.1, failIfFaulty: 0.6, swapped: false });
  });

  it("the recorded table is recomputed", () => {
    const rows = BW_LENGTHS.flatMap((T) =>
      BW_STARTS.map((s) => {
        const r = bwRow(T, s);
        const r3 = (x: number) => Number(x.toFixed(3)) + 0;
        return [T, s, r.iterations, r3(r.logLik), r3(r.trueLogLik), r3(r.stayWorking), r3(r.stayFaulty), r3(r.failIfWorking), r3(r.failIfFaulty), r.swapped, r.identical, r.capped];
      }),
    );
    expect(rows).toEqual(BW_RECORDED);
  }, 60000);
});
