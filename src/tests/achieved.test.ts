import { describe, expect, it } from "vitest";
import { ACHIEVED_PILOTS, achievedCurve, planAchieved, signAchievedPower, sprtAchievedPower } from "@/lib/statistics/achieved";
import { achievedPower } from "@/lib/statistics/reestimateSim";
import { seedsForPower, signTestPower, sprtPower } from "@/lib/statistics/power";
import { emptyPrereg, preregFingerprint, validPrereg, type PreregPlan } from "@/lib/persistence/prereg";
import { minFont, tickStride } from "@/hooks/useSvgScale";

describe("achieved power for sign-test and sequential plans", () => {
  it("a sign test planned from the meta lab's 6-1 pilot in 180 passes far less often than the planned 80%", () => {
    const a = signAchievedPower(6 / 180, 1 / 180, 180);
    expect(a.studies).toBe(1000);
    expect(a.pilotN).toBe(180);
    expect(a.fixed).toBeCloseTo(0.608, 3);
    expect(a.testedShare).toBeCloseTo(0.909, 3);
    expect(a.adjusted).toBe(a.fixed);
    // the planned power at the planned size, with the pilot's rates taken as exact, is at least 80%
    expect(signTestPower(seedsForPower(6 / 180, 1 / 180)!, 6 / 180, 1 / 180)).toBeGreaterThanOrEqual(0.8);
  });

  it("a balanced 18-12 pilot in 30 plans a test that passes about half the time", () => {
    const a = signAchievedPower(18 / 30, 12 / 30, 30);
    expect(a.fixed).toBeCloseTo(0.526, 3);
    expect(a.testedShare).toBeCloseTo(0.826, 3);
  });

  it("the sequential plan's achieved power is an exact sum over every possible pilot", () => {
    expect(sprtAchievedPower(6 / 7, 420, 30).fixed).toBeCloseTo(0.8466, 4);
    const small = sprtAchievedPower(0.6, 200, 30);
    expect(small.studies).toBe(0);
    expect(small.fixed).toBeCloseTo(0.4391, 4);
    expect(small.testedShare).toBeCloseTo(0.8246, 4);
    // a larger pilot plans closer to the truth, so achieved power rises toward the planned power
    const big = sprtAchievedPower(0.6, 200, 90);
    expect(big.fixed).toBeCloseTo(0.5792, 4);
    expect(big.fixed).toBeLessThan(sprtPower(0.6, 0.6, 200, 0.05, 0.2));
    // by hand for a 5-instance pilot: shares 3/5, 4/5, 5/5 plan a test; the weights are binomial
    const p = 0.7;
    const w = [10 * p ** 3 * (1 - p) ** 2, 5 * p ** 4 * (1 - p), p ** 5];
    const hand = w[0] * sprtPower(0.6, p, 50, 0.05, 0.2) + w[1] * sprtPower(0.8, p, 50, 0.05, 0.2) + w[2] * sprtPower(0.99, p, 50, 0.05, 0.2);
    expect(sprtAchievedPower(p, 50, 5).fixed).toBeCloseTo(hand, 12);
    expect(sprtAchievedPower(p, 50, 5).testedShare).toBeCloseTo(w[0] + w[1] + w[2], 12);
  });

  it("a plan's achieved power needs its pilot size, follows its kind, and is computed once per plan", () => {
    expect(planAchieved({ kind: "sign", n: 420, alpha: 0.05, rescue: 6 / 180, loss: 1 / 180 })).toBeNull();
    const sign: PreregPlan = { kind: "sign", n: 420, alpha: 0.05, rescue: 6 / 180, loss: 1 / 180, pilotN: 180 };
    const a = planAchieved(sign)!;
    expect(a.fixed).toBeCloseTo(0.608, 3);
    expect(planAchieved({ ...sign })).toBe(a);
    const ratio: PreregPlan = { kind: "ratio", n: 58, alpha: 0.05, meanLog: 0.034, sdLog: 0.166, margin: 0.1, marginKind: "noninferiority", pilotN: 90 };
    expect(planAchieved(ratio)!.fixed).toBe(achievedPower(0.034, 0.166, 0.1, "noninferiority", 400, 90).fixed);
    // a re-estimated plan simulates with its own cap
    const capped: PreregPlan = { ...ratio, reestimate: true, cap: 200 };
    expect(planAchieved(capped)!.adjusted).toBe(achievedPower(0.034, 0.166, 0.1, "noninferiority", 200, 90).adjusted);
    expect(planAchieved({ kind: "sprt", n: 200, alpha: 0.05, beta: 0.2, p1: 0.6, pilotN: 30 })!.fixed).toBeCloseTo(0.4391, 4);
    // a ratio plan without its pilot's mean and SD cannot be simulated
    expect(planAchieved({ kind: "ratio", n: 58, alpha: 0.05, pilotN: 30 })).toBeNull();
  });

  it("the pilot size joins the fingerprint only when present, and must be a whole number from 5 to 4,000", () => {
    const base = { ...emptyPrereg(), hypothesis: "h", test: "t", sampleSize: "s", decisionRule: "d" };
    const plan: PreregPlan = { kind: "sprt", n: 200, alpha: 0.05, beta: 0.2, p1: 0.6 };
    const withPilot = { ...base, plan: { ...plan, pilotN: 30 } };
    expect(preregFingerprint(withPilot)).not.toBe(preregFingerprint({ ...base, plan }));
    expect(preregFingerprint({ ...base, plan: { ...plan, pilotN: 31 } })).not.toBe(preregFingerprint(withPilot));
    expect(validPrereg(withPilot)!.plan).toEqual({ ...plan, pilotN: 30 });
    expect(validPrereg({ ...base, plan })!.plan).toEqual(plan);
    for (const bad of [4, 30.5, 4001]) expect(validPrereg({ ...base, plan: { ...plan, pilotN: bad } })).toBeNull();
  });
});

describe("achieved power against pilot size", () => {
  const pcts = (c: ReturnType<typeof achievedCurve>) => c!.points.map((p) => Math.round(1000 * p.rate) / 10);
  it("a capped sequential plan climbs toward its planned power and can never reach 80%", () => {
    const c = achievedCurve({ kind: "sprt", n: 200, alpha: 0.05, beta: 0.2, p1: 0.6 })!;
    expect(c.points.map((p) => p.pilotN)).toEqual(ACHIEVED_PILOTS);
    expect(pcts(c)).toEqual([43.9, 52.9, 57.9, 65.4, 69.9, 72, 72.9]);
    expect(c.studies).toBe(0);
    expect(c.first).toBeNull();
    expect(c.ceiling!).toBeCloseTo(sprtPower(0.6, 0.6, 200, 0.05, 0.2), 12);
    expect(c.ceiling!).toBeLessThan(0.8);
    for (const p of c.points) expect(p.rate).toBeLessThanOrEqual(c.ceiling! + 1e-12);
  });

  it("the meta lab's sign plan stays short of 80% up to 1,440 pilot instances, and the 6/7 SPRT reaches it at once", () => {
    const sign = achievedCurve({ kind: "sign", n: 420, alpha: 0.05, rescue: 6 / 180, loss: 1 / 180 })!;
    expect(pcts(sign)).toEqual([18.2, 46.9, 54.1, 60.8, 74, 77, 79.1]);
    expect(sign.first).toBeNull();
    expect(sign.studies).toBe(1000);
    expect(sign.ceiling!).toBeCloseTo(0.8115, 4);
    const sprt = achievedCurve({ kind: "sprt", n: 420, alpha: 0.05, beta: 0.2, p1: 6 / 7 })!;
    expect(sprt.first).toBe(30);
    expect(pcts(sprt)[0]).toBe(84.7);
  });

  it("a ratio plan without its pilot's mean and SD has no curve", () => {
    expect(achievedCurve({ kind: "ratio", n: 58, alpha: 0.05 })).toBeNull();
  });
});

describe("chart labels that stay readable on a phone", () => {
  it("keeps the design size on wide screens and grows to the pixel floor when the chart shrinks", () => {
    expect(minFont(10, 11, 480 / 576)).toBe(10);
    // a 480-unit chart drawn 350 px wide: 11 px needs 15.1 units
    expect(minFont(10, 11, 480 / 350)).toBe(15.1);
  });

  it("thins tick labels only when neighbours would collide", () => {
    // seven ratios across 402 units: 67 units apart; a six-character label at 12 units needs 54
    expect(tickStride(67, 12, 6)).toBe(1);
    // at 16.5 units (a phone) it needs 75, so every second label
    expect(tickStride(67, 16.5, 6)).toBe(2);
    // five characters at 15 units need 58.5 units: every third label when ticks are 20 apart
    expect(tickStride(20, 15, 5)).toBe(3);
  });
});
