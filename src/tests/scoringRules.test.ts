import { describe, expect, it } from "vitest";
import { bestReport, expectedMeanScores, expectedScore, forecastEvents, honestWins, meanScores, report, score, scoreTable, RULE_KEYS, FORECAST_SEED, FORECASTER_KEYS } from "@/lib/algorithms/scoringRules";
import { FORECAST_RUNS, SCORE_RECORDED, WINS_RECORDED } from "@/labs/decision/ScoringRulesLab";

describe("scoring rules", () => {
  it("score a report by hand", () => {
    expect(score("log", 0.7, 1)).toBeCloseTo(Math.log(0.7), 15);
    expect(score("log", 0.7, 0)).toBeCloseTo(Math.log(0.3), 15);
    expect(score("quadratic", 0.7, 1)).toBeCloseTo(0.91, 15);
    expect(score("quadratic", 0.7, 0)).toBeCloseTo(0.51, 15);
    expect(score("linear", 0.7, 0)).toBeCloseTo(0.3, 15);
    expect(score("spherical", 0.7, 1)).toBeCloseTo(0.7 / Math.sqrt(0.58), 15);
    expect(score("log", 1, 0)).toBe(-Infinity);
    // a zero-probability outcome does not count, even with ln 0
    expect(expectedScore("log", 1, 1)).toBe(0);
  });

  it("the log, quadratic and spherical rules are strictly proper", () => {
    for (const rule of ["log", "quadratic", "spherical"] as const)
      for (let i = 1; i <= 99; i++) {
        const p = i / 100;
        const b = bestReport(rule, p);
        expect(b.first).toBeCloseTo(p, 12);
        expect(b.last).toBeCloseTo(p, 12);
        expect(b.lossFromTruth).toBe(0);
        for (const q of [0.01, 0.2, 0.45, 0.55, 0.8, 0.99]) if (Math.abs(q - p) > 1e-9) expect(expectedScore(rule, p, q)).toBeLessThan(expectedScore(rule, p, p));
      }
  });

  it("the quadratic rule's expected loss splits into (p − q)² plus p(1 − p)", () => {
    for (const [p, q] of [[0.7, 0.7], [0.7, 1], [0.3, 0.6], [0.9, 0.1]])
      expect(1 - expectedScore("quadratic", p, q)).toBeCloseTo((p - q) * (p - q) + p * (1 - p), 14);
  });

  it("the linear rule rewards reporting 0 or 1", () => {
    for (let i = 1; i <= 99; i++) {
      const p = i / 100;
      const b = bestReport("linear", p);
      if (p > 0.5) expect([b.first, b.last]).toEqual([1, 1]);
      else if (p < 0.5) expect([b.first, b.last]).toEqual([0, 0]);
      else expect([b.first, b.last]).toEqual([0, 1]);
      expect(b.lossFromTruth).toBeCloseTo(Math.max(p, 1 - p) - (p * p + (1 - p) * (1 - p)), 12);
    }
  });

  it("the recorded best-report table is recomputed", () => {
    expect(scoreTable().map((r) => [r.p, r.rule, r.first, r.last, Number(r.lossFromTruth.toFixed(4))])).toEqual(SCORE_RECORDED);
  });
});

describe("scoring many forecasts", () => {
  it("forecasters report what they claim to", () => {
    expect(report("honest", 0.7)).toBe(0.7);
    expect(report("extreme", 0.7)).toBe(1);
    expect(report("extreme", 0.3)).toBe(0);
    expect(report("hedged", 0.7)).toBeCloseTo(0.6, 15);
    expect(report("sharpened", 0.7)).toBeCloseTo(0.343 / (0.343 + 0.027), 15);
  });

  it("seeded events are reproducible and the long-run mean approaches the expected mean", () => {
    expect(forecastEvents(FORECAST_SEED + 3, 50)).toEqual(forecastEvents(FORECAST_SEED + 3, 50));
    const ev = forecastEvents(FORECAST_SEED, 20000);
    for (const rule of RULE_KEYS) {
      const m = meanScores(rule, ev);
      const e = expectedMeanScores(rule);
      // about four standard errors of a 20,000-event mean
      for (const f of FORECASTER_KEYS) if (Number.isFinite(e[f])) expect(Math.abs(m[f] - e[f])).toBeLessThan(0.03);
      const best = FORECASTER_KEYS.reduce((a, b) => (e[b] > e[a] ? b : a));
      expect(best).toBe(rule === "linear" ? "extreme" : "honest");
    }
    expect(expectedMeanScores("log").extreme).toBe(-Infinity);
  });

  it("the recorded win counts are recomputed", () => {
    const rows = RULE_KEYS.flatMap((rule) =>
      [20, 100, 500].map((n) => {
        const w = honestWins(rule, FORECAST_RUNS, n);
        return [rule, n, w.sharpened, w.extreme, w.hedged];
      }),
    );
    expect(rows).toEqual(WINS_RECORDED);
  }, 60000);
});
