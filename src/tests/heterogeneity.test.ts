import { describe, expect, it } from "vitest";
import { chiSquareTail, gapBound, gapBoundFor, heterogeneity, homogeneityPower, patternBounds, pearsonChi2 } from "@/lib/statistics/heterogeneity";
import { AGREE_POWER_DETECTED, PATTERN_BOUNDS, RUNS_ROWS, WINDOW_ROWS } from "@/data/findings";
import { round } from "@/lib/statistics/stats";

describe("homogeneity of win shares across groups", () => {
  it("the χ² tail matches standard critical values", () => {
    expect(round(chiSquareTail(3.841, 1), 3)).toBe(0.05);
    expect(round(chiSquareTail(11.07, 5), 3)).toBe(0.05);
    expect(round(chiSquareTail(15.086, 5), 3)).toBe(0.01);
    expect(round(chiSquareTail(20, 10), 4)).toBe(0.0293);
    expect(chiSquareTail(0, 3)).toBe(1);
  });

  it("with two groups the exact p-value is Fisher's two-sided test, and it sums every table with the same margins", () => {
    // [[3, 1], [1, 3]]: Fisher's exact two-sided p = 34/70
    expect(heterogeneity([[3, 1], [1, 3]]).pExact).toBeCloseTo(34 / 70, 10);
    // the most even split possible gives p = 1; the most extreme of three groups gives the smallest p
    expect(heterogeneity([[2, 2], [2, 2], [2, 2]]).pExact).toBeCloseTo(1, 10);
    const extreme = heterogeneity([[4, 0], [0, 4], [2, 2]]);
    const other = heterogeneity([[3, 1], [1, 3], [2, 2]]);
    expect(extreme.pExact).toBeLessThan(other.pExact);
    // groups with no decisive tower carry no information and are dropped; one group left means nothing to compare
    expect(heterogeneity([[3, 1], [0, 0], [1, 3]]).df).toBe(1);
    expect(heterogeneity([[5, 2]])).toMatchObject({ df: 0, pExact: 1 });
    expect(heterogeneity([[5, 0], [3, 0]])).toMatchObject({ chi2: 0, pExact: 1 });
  });

  it("checks itself against a brute-force count over every way of dealing the wins", () => {
    const rows: [number, number][] = [[3, 2], [1, 4], [4, 1], [2, 2]];
    const ns = rows.map(([w, l]) => w + l);
    const balls = ns.flatMap((n, g) => Array<number>(n).fill(g));
    const W = rows.reduce((a, [w]) => a + w, 0);
    const N = balls.length;
    const share = W / N;
    const stat = (ws: number[]) => ws.reduce((a, w, g) => a + (w - ns[g] * share) ** 2 / (ns[g] * share * (1 - share)), 0);
    const obs = stat(rows.map(([w]) => w));
    let hit = 0;
    let all = 0;
    for (let mask = 0; mask < 1 << N; mask++) {
      let bits = 0;
      for (let m = mask; m; m &= m - 1) bits++;
      if (bits !== W) continue;
      const ws = ns.map(() => 0);
      for (let i = 0; i < N; i++) if (mask & (1 << i)) ws[balls[i]]++;
      all++;
      if (stat(ws) >= obs - 1e-9) hit++;
    }
    expect(heterogeneity(rows).pExact).toBeCloseTo(hit / all, 10);
  });

  it("the six windows and the six planned tests", () => {
    const own300 = heterogeneity(WINDOW_ROWS.map((w) => w.own.rows[0]));
    expect([own300.won, own300.lost, own300.df, round(own300.chi2, 2), round(own300.pExact, 3)]).toEqual([19, 19, 5, 11.13, 0.04]);
    const planned = heterogeneity(RUNS_ROWS.map((r) => [r.won, r.lost]));
    expect([planned.won, planned.lost, round(planned.chi2, 2), round(planned.pExact, 2), round(planned.pApprox, 2)]).toEqual([153, 36, 3.15, 0.69, 0.68]);
  });

  const sizes = RUNS_ROWS.map((r) => r.won + r.lost);
  const base = RUNS_ROWS.reduce((a, r) => a + r.won, 0) / sizes.reduce((a, b) => a + b, 0);
  it("the power check: seeded, alternating shares around the pooled share, progress reported", () => {
    const ticks: number[] = [];
    const a = homogeneityPower(sizes, base, [0.2], 100, 83, (d) => ticks.push(d));
    expect(a).toEqual(homogeneityPower(sizes, base, [0.2], 100, 83));
    expect(a[0]).toMatchObject({ gap: 0.2, sims: 100, detected: 73 });
    expect([round(a[0].low, 3), round(a[0].high, 3)]).toEqual([0.71, 0.91]);
    expect(ticks.at(-1)).toBe(100);
    // a share pushed past 1 is clamped
    expect(homogeneityPower([10, 10], 0.95, [0.3], 5)[0].high).toBe(1);
  }, 120_000);

  it("replays the recorded power check: 1,000 sets per gap at the planned tests' sizes", () => {
    const rows = homogeneityPower(sizes, base);
    expect(rows.map((r) => r.detected)).toEqual(AGREE_POWER_DETECTED);
    expect(rows[0].power).toBeLessThanOrEqual(0.05);
  }, 1_200_000);

  it("inverting the check: which three-and-three gaps the planned tests' χ² rules out", () => {
    const obs = pearsonChi2(RUNS_ROWS.map((r): [number, number] => [r.won, r.lost]));
    expect(obs).toBeCloseTo(heterogeneity(RUNS_ROWS.map((r) => [r.won, r.lost])).chi2, 12);
    expect(pearsonChi2([[4, 0], [3, 0]])).toBe(0);
    const g = gapBound(sizes, base, obs);
    expect(g.rows.slice(0, 13).map((r) => r.atMost)).toEqual([317, 297, 278, 230, 181, 130, 88, 45, 21, 10, 3, 0, 0]);
    expect(g.bound).toBe(0.14);
    expect(g).toEqual(gapBound(sizes, base, obs));
    // a perfectly even set of groups is never ruled out at gap 0, and an impossible χ² is ruled out everywhere
    expect(gapBound([10, 10], 0.5, 1e9, [0, 0.2], 50).bound).toBeNull();
    expect(gapBound([10, 10], 0.5, -1, [0, 0.2], 50).bound).toBe(0);
  });

  it("bounds under other patterns: one group off, and a trend in a covariate", () => {
    const groups = RUNS_ROWS.map((r) => ({ won: r.won, lost: r.lost, x: r.blocks }));
    const pb = patternBounds(groups);
    expect(pb.map((b) => [b.pattern, b.bound])).toEqual([["split", 0.14], ["oneOff", 0.26], ["trend", 0.24]]);
    // the walkthrough page shows the recorded scan
    expect(pb).toEqual(PATTERN_BOUNDS);
    expect(pb[1].cases.map((c) => c.bound)).toEqual([0.2, 0.24, 0.2, 0.2, 0.22, 0.26]);
    expect(pb[2].cases.map((c) => [c.label, c.bound])).toEqual([["rising", 0.22], ["falling", 0.24]]);
    // the split pattern through the general scan matches gapBound exactly, and one pattern can be asked for alone
    const obs = pearsonChi2(groups.map((g) => [g.won, g.lost]));
    expect(gapBoundFor(sizes, (gap) => sizes.map((_, i) => (i % 2 === 0 ? base - gap / 2 : base + gap / 2)), obs)).toEqual(gapBound(sizes, base, obs));
    expect(patternBounds(groups, undefined, undefined, "trend")).toEqual([pb[2]]);
    // a covariate with no spread gives no trend, so nothing is ruled out beyond what agreement itself allows
    expect(patternBounds(groups.map((g) => ({ ...g, x: 8 })), 200, 84, "trend")[0].bound).toBeNull();
  }, 120_000);
});
