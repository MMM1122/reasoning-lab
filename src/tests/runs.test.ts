import { describe, expect, it } from "vitest";
import { runsProbability, runsTest } from "@/lib/statistics/runs";

describe("the runs test", () => {
  it("has an exact distribution that sums to one and has the textbook mean", () => {
    for (const [n1, n2] of [[2, 2], [3, 5], [25, 6], [15, 3], [33, 6], [10, 10]]) {
      const top = 2 * Math.min(n1, n2) + (n1 === n2 ? 0 : 1);
      const ps = Array.from({ length: top }, (_, i) => runsProbability(i + 1, n1, n2));
      expect(ps.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
      expect(ps.reduce((a, q, i) => a + (i + 1) * q, 0)).toBeCloseTo(1 + (2 * n1 * n2) / (n1 + n2), 10);
    }
  });

  it("matches hand counts on small orders", () => {
    // ++--, +-+-, +--+, -++-, -+-+, --++: two orders each with 2, 3 and 4 runs
    expect([2, 3, 4].map((r) => runsProbability(r, 2, 2))).toEqual([1 / 3, 1 / 3, 1 / 3]);
    const a = runsTest("++--");
    expect([a.n1, a.n2, a.runs, a.expected]).toEqual([2, 2, 2, 3]);
    expect(a.pFew).toBeCloseTo(1 / 3, 12);
    expect(a.p).toBeCloseTo(2 / 3, 12);
    // perfect alternation of three and three: 2 of the 20 orders
    const b = runsTest("+-+-+-");
    expect(b.runs).toBe(6);
    expect(b.pMany).toBeCloseTo(0.1, 12);
    expect(b.p).toBeCloseTo(0.2, 12);
    // all of one kind: a single run and nothing to test
    expect(runsTest("+++")).toMatchObject({ runs: 1, n2: 0, p: 1 });
    // the minus sign the views print counts like a hyphen
    expect(runsTest("+−+").runs).toBe(3);
  });

  it("flags clustering: all the losses together", () => {
    const r = runsTest("+".repeat(12) + "-".repeat(6) + "+".repeat(12));
    expect(r.runs).toBe(3);
    expect(r.pFew).toBeLessThan(0.001);
  });
});
