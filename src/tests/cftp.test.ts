import { describe, expect, it } from "vitest";
import { cftp, exactFixedTv, forwardCoalescence, SAMPLERS, samplerRow, update } from "@/lib/algorithms/cftp";
import { CFTP_RECORDED } from "@/labs/bayesian/CftpLab";

describe("coupling from the past", () => {
  it("the update keeps order and its stationary distribution is uniform", () => {
    const n = 6;
    for (const u of [0.1, 0.3, 0.6, 0.8])
      for (let x = 0; x < n - 1; x++) expect(update(x, u, n)).toBeLessThanOrEqual(update(x + 1, u, n));
    // one step from the uniform distribution stays uniform
    const next = new Array(n).fill(0);
    for (let x = 0; x < n; x++) {
      next[update(x, 0.1, n)] += 0.25 / n;
      next[update(x, 0.9, n)] += 0.25 / n;
      next[x] += 0.5 / n;
    }
    next.forEach((v) => expect(v).toBeCloseTo(1 / n, 12));
  });
  it("each attempt doubles the horizon and reuses the recent random numbers", () => {
    const r = cftp(8, 34001);
    expect(r.attempts.map((a) => a.T)).toEqual(r.attempts.map((_, i) => 2 ** i));
    expect(r.attempts.slice(0, -1).every((a) => !a.coalesced)).toBe(true);
    expect(r.attempts.at(-1)!.coalesced).toBe(true);
    expect(r.steps).toBe(2 * r.attempts.reduce((s, a) => s + a.T, 0));
  });
  it("every starting state run from −T with the same numbers ends at the reported value", () => {
    for (const seed of [34001, 34002, 34003]) {
      const n = 7;
      const r = cftp(n, seed);
      const T = r.attempts.at(-1)!.T;
      // rebuild the random numbers in the order CFTP drew them
      const again = cftp(n, seed, false);
      expect(again.value).toBe(r.value);
      const tops = r.attempts.at(-1)!.top,
        bottoms = r.attempts.at(-1)!.bottom;
      expect(tops.length).toBe(T + 1);
      expect(tops[T]).toBe(bottoms[T]);
      for (let i = 0; i <= T; i++) expect(tops[i]).toBeGreaterThanOrEqual(bottoms[i]);
    }
  });
  it("forward coalescence always reports an end state", () => {
    for (let s = 1; s <= 200; s++) expect([0, 9]).toContain(forwardCoalescence(10, s).value);
  });
  it("the exact distance of a fixed forward run shrinks with T and tends to 0", () => {
    expect(exactFixedTv(8, 0)).toBeCloseTo(7 / 8, 12);
    let prev = 1;
    for (const T of [4, 16, 64, 256, 1024]) {
      const d = exactFixedTv(8, T);
      expect(d).toBeLessThan(prev);
      prev = d;
    }
    expect(prev).toBeLessThan(1e-6);
  });
  it("CFTP's measured distance is within sampling noise, unlike the biased samplers", () => {
    const get = (s: string) => CFTP_RECORDED.find((r) => r.sampler === s)!.cells;
    get("cftp").forEach((c, i) => expect(c.tv).toBeLessThan(get("direct")[i].tv + 0.02));
    get("coalescence").forEach((c) => expect(c.ends).toBe(1));
    get("fixedN").forEach((c) => expect(c.exact).toBeGreaterThan(0.4));
  });
  it("the recorded table is what the procedures produce", () => {
    expect(SAMPLERS.map((s) => samplerRow(s))).toEqual(CFTP_RECORDED);
  }, 60000);
});
