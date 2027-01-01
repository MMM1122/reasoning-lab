import { describe, expect, it } from "vitest";
import { betaDraw, calibrationAt, depthFor, gittinsIndex, gittinsRows, index } from "@/lib/algorithms/gittins";
import { mulberry32 } from "@/lib/random/rng";
import { GITTINS_RECORDED } from "@/labs/reinforcement/GittinsLab";

describe("Gittins index", () => {
  it("a fresh arm's index at γ = 0.9 is about 0.703, well above its mean of 0.5", () => {
    expect(index(1, 1, 0.9)).toBeCloseTo(0.7029, 3);
    expect(index(1, 1, 0.95)).toBeCloseTo(0.7614, 3);
  });

  it("the tree is deep enough: four times deeper moves the index by less than 0.0005", () => {
    for (const gamma of [0.5, 0.9, 0.95, 0.99])
      for (const [a, b] of [[1, 1], [3, 1], [1, 4], [6, 6]]) expect(Math.abs(gittinsIndex(a, b, gamma, depthFor(gamma)) - gittinsIndex(a, b, gamma, 4 * depthFor(gamma)))).toBeLessThan(5e-4);
  });

  it("is at least the posterior mean, rises with successes and γ, and its bonus shrinks with evidence", () => {
    for (const gamma of [0.7, 0.9]) {
      for (let a = 1; a <= 5; a++)
        for (let b = 1; b <= 5; b++) {
          expect(index(a, b, gamma)).toBeGreaterThanOrEqual(a / (a + b) - 1e-9);
          expect(index(a + 1, b, gamma)).toBeGreaterThan(index(a, b, gamma));
        }
      expect(index(5, 5, gamma) - 0.5).toBeLessThan(index(1, 1, gamma) - 0.5);
    }
    expect(index(2, 3, 0.95)).toBeGreaterThan(index(2, 3, 0.9));
  });

  it("calibration: below the index pulling beats retiring, above it retiring wins", () => {
    const v = index(1, 1, 0.9);
    const lo = calibrationAt(1, 1, 0.9, v - 0.01),
      hi = calibrationAt(1, 1, 0.9, v + 0.01);
    expect(lo.pull).toBeGreaterThan(lo.retire);
    expect(hi.pull).toBeLessThan(hi.retire);
  });

  it("Beta draws have the right mean", () => {
    const rng = mulberry32(3);
    let s = 0;
    for (let i = 0; i < 20000; i++) s += betaDraw(rng, 3, 7);
    expect(s / 20000).toBeCloseTo(0.3, 2);
  });

  it("the recorded table matches a fresh run", { timeout: 180000 }, () => {
    expect(gittinsRows()).toEqual(GITTINS_RECORDED);
  });
});
