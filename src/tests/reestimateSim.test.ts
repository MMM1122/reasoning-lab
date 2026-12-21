import { describe, expect, it } from "vitest";
import { CURVE_RATIOS, PILOT_SIZES, achievedPower, pilotSizeCurves, reestimationCurve, simulateReestimation } from "@/lib/statistics/reestimateSim";
import { basisRate, curveShift, pilotGain } from "@/labs/planning/PlanTestResults";

describe("sample-size re-estimation with the truth known", () => {
  it("at the margin, neither plan's false-pass rate rises above the one-sided 2.5% level by much", () => {
    const r = simulateReestimation(Math.log(1.1), 0.25, 0.1, 4000, 45);
    expect(r.studies).toBe(4000);
    expect(r.tested).toBe(591);
    expect([r.fixedPasses, r.adjustedPasses]).toEqual([15, 12]);
    expect(r.fixedPasses / r.tested).toBeCloseTo(0.0254, 3);
    expect(r.adjustedPasses / r.tested).toBeLessThan(0.035);
    expect(r.fixedMeanN).toBeCloseTo(107.5, 1);
    expect(r.adjustedMeanN).toBeCloseTo(112.4, 1);
  });

  it("with no true difference, both plans pass 71–74% of tested studies, short of the planned 80%", () => {
    const r = simulateReestimation(0, 0.25, 0.1, 4000, 46);
    expect(r.tested).toBe(3355);
    expect([r.fixedPasses, r.adjustedPasses]).toEqual([2381, 2470]);
    expect(r.fixedPasses / r.tested).toBeCloseTo(0.71, 2);
    expect(r.adjustedPasses / r.tested).toBeCloseTo(0.736, 3);
    expect(r.adjustedPasses).toBeGreaterThan(r.fixedPasses);
  });

  it("is reproducible from its seed and never re-estimates below the interim size", () => {
    const a = simulateReestimation(0.05, 0.3, 0.2, 300, 7);
    expect(simulateReestimation(0.05, 0.3, 0.2, 300, 7)).toEqual(a);
    expect(a.adjustedMeanN).toBeGreaterThanOrEqual(a.fixedMeanN / 2);
    expect(a.fixedPasses).toBeLessThanOrEqual(a.tested);
  });

  it("a test that is never within reach runs no study", () => {
    const r = simulateReestimation(Math.log(1.3), 0.25, 0.1, 200, 3);
    expect(r.tested).toBe(0);
    expect([r.fixedMeanN, r.adjustedMeanN]).toEqual([0, 0]);
  });

  it("the power curve: re-estimation passes about 2 points more often below the margin, and both sit near 2.5% at it", () => {
    const c = reestimationCurve(0.25, 0.1);
    expect(c.map((p) => p.ratio)).toEqual(CURVE_RATIOS);
    expect(c.map((p) => p.tested)).toEqual([1475, 1425, 1295, 1025, 723, 448, 229]);
    // power falls as the truth nears the margin, for both plans
    for (let i = 1; i < c.length; i++) expect(c[i].fixedRate).toBeLessThan(c[i - 1].fixedRate);
    for (const p of c.slice(0, -1)) expect(p.adjustedRate).toBeGreaterThanOrEqual(p.fixedRate);
    expect(c[0].adjustedRate).toBeCloseTo(0.804, 3);
    expect(c[6].fixedRate).toBeCloseTo(0.026, 3);
    expect(c[6].adjustedRate).toBeCloseTo(c[6].fixedRate, 10);
    const shift = curveShift(c, 0.1);
    expect(shift.got).toBe("higher");
    expect(shift.diff).toBeCloseTo(0.0225, 3);
    // each point is simulateReestimation with its own seed
    const p3 = simulateReestimation(0, 0.25, 0.1, 1500, 62);
    expect(c[2].tested).toBe(p3.tested);
    expect(c[2].fixedRate).toBe(p3.fixedPasses / p3.tested);
  });

  it("larger pilots bring the fixed plan's pass rate closer to the planned 80%, and screen out more studies at the margin", () => {
    const curves = pilotSizeCurves(0.25, 0.1);
    expect(curves.map((c) => c.pilotN)).toEqual(PILOT_SIZES);
    // the 30-instance curve is the power curve itself
    expect(curves[0].points).toEqual(reestimationCurve(0.25, 0.1));
    const g = pilotGain(curves);
    expect(g.at1.map((r) => Math.round(1000 * r) / 10)).toEqual([70.9, 75, 77.2]);
    expect(g.got).toBe("closer");
    expect(curves.map((c) => c.points[c.points.length - 1].tested)).toEqual([229, 95, 52]);
    // counted over every study, false passes at the margin stay far below 2.5%
    for (const c of curves) {
      const m = c.points[c.points.length - 1];
      expect((m.tested * m.fixedRate) / m.studies).toBeLessThan(0.005);
    }
  });

  it("restates a tested-only rate over every study", () => {
    const p = { tested: 1295, studies: 1500 };
    expect(basisRate(p, 0.709, "tested")).toBe(0.709);
    expect(basisRate(p, 918 / 1295, "all")).toBeCloseTo(918 / 1500, 12);
  });

  it("achieved power: sizing from a fresh pilot falls short of the planned 80%, less so with a larger pilot", () => {
    // the notebook calculator's default ratio plan (mean −0.1, SD 0.2, no margin): two-sided difference test
    const def = achievedPower(-0.1, 0.2, undefined, "equivalence");
    expect([def.fixed, def.adjusted, def.testedShare]).toEqual([0.7655, 0.786, 0.9695]);
    // the towers' non-inferiority plan, from 30 and from 90 pilot instances
    const t30 = achievedPower(0.034, 0.166, 0.1, "noninferiority");
    const t90 = achievedPower(0.034, 0.166, 0.1, "noninferiority", 400, 90);
    expect([t30.fixed, t90.fixed]).toEqual([0.6515, 0.78]);
    expect(t90.testedShare).toBeGreaterThan(t30.testedShare);
    // equivalence plans are simulated with their own pass rule
    expect(achievedPower(0, 0.2, 0.1, "equivalence").fixed).toBeCloseTo(0.818, 3);
  });
});
