import { describe, expect, it } from "vitest";
import { actor, cfr, cfrRows, exploitability, expectedValue, infosetStep, INFOSETS, kuhnEquilibrium, KUHN_VALUE, matchRegrets, payoff, pureStrategies, uniformStrategy } from "@/lib/algorithms/cfr";
import { CFR_RECORDED } from "@/labs/multi-agent/CfrLab";

describe("CFR on Kuhn poker", () => {
  it("has twelve information sets, 64 pure strategies a side and the right payoffs", () => {
    expect(INFOSETS).toHaveLength(12);
    expect(pureStrategies(0)).toHaveLength(64);
    expect(INFOSETS.filter((k) => actor(k.slice(1)) === 1).sort()).toEqual(["Jb", "Jp", "Kb", "Kp", "Qb", "Qp"]);
    expect(payoff("pp", 2, 0)).toBe(1);
    expect(payoff("pbb", 0, 1)).toBe(-2);
    expect(payoff("pbp", 2, 0)).toBe(-1);
    expect(payoff("bp", 0, 2)).toBe(1);
    expect(payoff("bb", 1, 0)).toBe(2);
  });

  it("regret matching and one information-set update", () => {
    expect(matchRegrets([-1, -2])).toEqual([0.5, 0.5]);
    expect(matchRegrets([3, -1])).toEqual([1, 0]);
    const st = infosetStep([0.6, 0.2], [0.1, 0.9]);
    expect(st.strategy[0]).toBeCloseTo(0.75, 12);
    expect(st.strategy[1]).toBeCloseTo(0.25, 12);
    expect(st.regret[0]).toBeCloseTo(0.4, 12);
    expect(st.regret[1]).toBeCloseTo(0.8, 12);
    expect(infosetStep([0.1, 0.2], [0, 1], true).regret[0]).toBe(0);
  });

  it("Kuhn's equilibria are unexploitable and worth −1/18 to player 1", () => {
    for (const a of [0, 0.1, 0.2, 1 / 3]) {
      const e = kuhnEquilibrium(a);
      expect(exploitability(e).value).toBeLessThan(1e-12);
      expect(expectedValue(e, e)).toBeCloseTo(KUHN_VALUE, 12);
    }
    // α outside [0, 1/3] is not an equilibrium
    expect(exploitability(kuhnEquilibrium(0.3334 + 0.05)).value).toBeGreaterThan(1e-4);
    expect(exploitability(uniformStrategy()).value).toBeCloseTo((0.5 + 5 / 12) / 2, 12);
  });

  it("the average strategy approaches an equilibrium and its exploitability keeps a best response's view", () => {
    for (const algo of ["cfr", "rmplus", "cfrplus"] as const) {
      const s = cfr(algo, 2000, [100, 2000]);
      expect(s[1].averageExpl).toBeLessThan(s[0].averageExpl);
      const e = exploitability(s[1].average);
      expect(e.br1).toBeGreaterThanOrEqual(KUHN_VALUE - 1e-12);
      expect(e.br2).toBeGreaterThanOrEqual(-KUHN_VALUE - 1e-12);
      expect(Math.abs(expectedValue(s[1].average, s[1].average) - KUHN_VALUE)).toBeLessThan(0.01);
      // player 1's average keeps Kuhn's relation: bet K about three times as often as J
      expect(Math.abs(s[1].average.K[1] - 3 * s[1].average.J[1])).toBeLessThan(0.05);
    }
  });

  it("matches the recorded table", () => {
    expect(cfrRows()).toEqual(CFR_RECORDED);
  }, 60000);
});
