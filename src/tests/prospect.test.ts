import { describe, expect, it } from "vitest";
import { EXPECTED_VALUE, prospectValue, PT_PROBLEMS, ptChoices, ptGrid, TK92, value, weight, type Lottery } from "@/lib/algorithms/prospect";
import { allaisChoices } from "@/lib/algorithms/decision";
import { mulberry32 } from "@/lib/random/rng";

describe("prospect theory", () => {
  it("the weighting function: w(0) = 0, w(1) = 1, increasing, overweighting small and underweighting large probabilities when γ < 1", () => {
    for (const g of [0.3, 0.61, 0.8]) {
      expect(weight(0, g)).toBe(0);
      expect(weight(1, g)).toBe(1);
      expect(weight(0.01, g)).toBeGreaterThan(0.01);
      expect(weight(0.99, g)).toBeLessThan(0.99);
      for (let p = 0.01; p < 0.99; p += 0.01) expect(weight(p + 0.01, g)).toBeGreaterThan(weight(p, g));
    }
    for (let p = 0; p <= 1; p += 0.1) expect(weight(p, 1)).toBeCloseTo(p, 12);
    expect(weight(0.1, 0.61)).toBeCloseTo(0.1863, 4);
  });
  it("the value function: concave gains, convex losses, steeper by λ", () => {
    expect(value(100, TK92)).toBeCloseTo(100 ** 0.88, 12);
    expect(value(-100, TK92)).toBeCloseTo(-2.25 * 100 ** 0.88, 12);
    expect(value(0, TK92)).toBe(0);
  });
  it("with α = γ = λ = 1 the prospect value is the expected value, and decision weights of a gains-only lottery sum to 1", () => {
    const r = mulberry32(5);
    for (let k = 0; k < 100; k++) {
      const n = 2 + Math.floor(r() * 3);
      const ps = Array.from({ length: n }, () => r());
      const z = ps.reduce((a, x) => a + x, 0);
      const l: Lottery = ps.map((p) => [p / z, Math.round(r() * 200 - 100)] as const);
      expect(prospectValue(l, EXPECTED_VALUE).total).toBeCloseTo(l.reduce((a, [p, x]) => a + p * x, 0), 9);
      const gains: Lottery = l.map(([p, x]) => [p, Math.abs(x) + 1] as const);
      const pv = prospectValue(gains, TK92);
      expect(pv.terms.reduce((a, t) => a + t.pi, 0)).toBeCloseTo(1, 6);
    }
  });
  it("rank dependence keeps first-order dominance: raising a prize never lowers the value", () => {
    const base: Lottery = [[0.3, 10], [0.5, 40], [0.2, -20]];
    for (const q of [TK92, { alpha: 0.5, lambda: 3, gamma: 0.3 }]) {
      const v0 = prospectValue(base, q).total;
      expect(prospectValue([[0.3, 15], [0.5, 40], [0.2, -20]], q).total).toBeGreaterThan(v0);
      expect(prospectValue([[0.3, 10], [0.5, 40], [0.2, -10]], q).total).toBeGreaterThan(v0);
    }
  });
  it("with γ = 1 the Allais pattern never appears, agreeing with the expected-utility argument", () => {
    for (let a = 0.1; a <= 1.001; a += 0.05) {
      const c = ptChoices({ alpha: a, gamma: 1, lambda: 1 });
      expect(c.allaisPattern).toBe(false);
      const eu = allaisChoices(1 / 5 ** a);
      expect(c.values.allais1.a > c.values.allais1.b).toBe(eu.first === "1A");
    }
  });
  it("the 1992 estimates: framing reversal and the declined flip, but not the Allais pattern with these prizes", () => {
    const c = ptChoices(TK92);
    expect(c.framingReversal).toBe(true);
    expect(c.rejectsMixed).toBe(true);
    expect(c.allaisPattern).toBe(false);
    expect(c.values.allais1.b).toBeCloseTo(1.4932, 4);
    expect(prospectValue(PT_PROBLEMS.allais1.a, TK92).total).toBe(1);
  });
  it("the grid: 16 Allais settings, 67 framing reversals, and the flip declined exactly when λ > 1.5^α", () => {
    const g = ptGrid();
    expect(g.ag.filter((r) => r.allaisPattern).length).toBe(16);
    expect(g.ag.filter((r) => r.framingReversal).length).toBe(67);
    expect(g.ag.filter((r) => r.framingReversal && r.alpha === 1).map((r) => r.gamma)).toEqual([0.3, 0.4, 0.5]);
    for (const r of g.al) expect(r.rejectsMixed).toBe(r.lambda > 1.5 ** r.alpha + 1e-12);
  });
});
