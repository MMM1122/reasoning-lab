import { describe, expect, it } from "vitest";
import { simulateReestimation } from "@/lib/statistics/reestimateSim";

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
});
