import { describe, expect, it } from "vitest";
import { ACHIEVED_PILOTS, SHRINK_STRENGTHS, achievedCurve, nextReplication, pooledShare, sequenceBudget, sprtCapCurve, sprtStopEstimate, stopEstimateCheck, stopEstimateCurve, COVERAGE_SHARES, SPRT_CAPS, plannedFor, planAchieved, replicationGuard, runAchievedJob, shrinkEvidence, shrinkSweep, signAchievedPower, sprtAchievedPower, targetSearch } from "@/lib/statistics/achieved";
import { achievedPower } from "@/lib/statistics/reestimateSim";
import { betaCdf, betaQuantile, lnGamma, normalQuantile, ratioTestSize, seedsForPower, sequentialSignTest, signTestP, signTestPower, sprtOperating, sprtPower } from "@/lib/statistics/power";
import { mulberry32 } from "@/lib/random/rng";
import { emptyPrereg, familyReport, lockPrereg, planPower, preregFingerprint, reestimatedSize, sizedFor, validPrereg, type PreregPlan } from "@/lib/persistence/prereg";
import { SELECTION_TESTS } from "@/data/findings";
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

  it("the meta lab's sign plan stays short of 80% up to 1,440 pilot instances, and the 6/7 SPRT reaches it at once", { timeout: 30000 }, () => {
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

describe("planning for more than 80% power", () => {
  const ach = (r: ReturnType<typeof targetSearch>) => r!.rows.map((x) => (x.achieved === null ? null : Math.round(1000 * x.achieved) / 10));
  it("the normal quantile matches tabled values, and ratio tests size by hand at 90%", () => {
    expect(normalQuantile(0.8)).toBeCloseTo(0.841621, 6);
    expect(normalQuantile(0.9)).toBeCloseTo(1.281552, 6);
    expect(normalQuantile(0.95)).toBeCloseTo(1.644854, 6);
    expect(normalQuantile(0.975)).toBeCloseTo(1.959964, 6);
    expect(normalQuantile(0.01)).toBeCloseTo(-2.326348, 6);
    expect(normalQuantile(0)).toBeNaN();
    // ((1.959964 + 1.281552) × 0.2 / 0.1)² = 6.483² = 42.03 → 43
    expect(ratioTestSize(-0.1, 0.2, 400, 0.9)).toBe(43);
    expect(ratioTestSize(-0.1, 0.2)).toBe(32);
  });

  it("re-sizes each kind of plan for a planned power, recording it only when it is not 80%", () => {
    const sign: PreregPlan = { kind: "sign", n: 420, alpha: 0.05, rescue: 6 / 180, loss: 1 / 180, pilotN: 180 };
    expect(plannedFor(sign, 0.9)).toEqual({ ...sign, n: 530, target: 0.9 });
    expect(plannedFor({ ...sign, target: 0.9 }, 0.8)).toEqual(sign);
    expect(planPower(plannedFor(sign, 0.9)!)!).toBeGreaterThanOrEqual(0.9);
    const sprt: PreregPlan = { kind: "sprt", n: 200, alpha: 0.05, beta: 0.2, p1: 0.6 };
    expect(plannedFor(sprt, 0.9)).toEqual({ ...sprt, beta: 0.1 });
    expect(plannedFor({ kind: "sign", n: 10, alpha: 0.05, rescue: 0.1, loss: 0.2 }, 0.9)).toBeNull();
    // a re-estimated plan keeps its planned power at the interim
    const re: PreregPlan = { kind: "ratio", n: 43, alpha: 0.05, meanLog: -0.1, sdLog: 0.2, reestimate: true, target: 0.9 };
    expect(reestimatedSize(re, 0.2)).toBe(43);
    expect(reestimatedSize({ ...re, target: undefined }, 0.2)).toBe(32);
  });

  it("raising the planned power cannot rescue the meta lab's 6-1 pilot, but does rescue a ratio plan", { timeout: 60000 }, () => {
    const sign = targetSearch({ kind: "sign", n: 420, alpha: 0.05, rescue: 6 / 180, loss: 1 / 180, pilotN: 180 })!;
    expect(sign.rows.map((r) => r.n)).toEqual([420, 460, 530, 630]);
    expect(ach(sign)).toEqual([60.8, 65.7, 70.9, 74.7]);
    expect(sign.first).toBeNull();
    const ratio = targetSearch({ kind: "ratio", n: 32, alpha: 0.05, meanLog: -0.1, sdLog: 0.2, pilotN: 30 })!;
    expect(ratio.rows.map((r) => r.n)).toEqual([32, 36, 43, 52]);
    expect(ach(ratio)).toEqual([76.6, 78, 80.7, 83.7]);
    expect(ratio.first).toBe(0.9);
    const sprt = targetSearch({ kind: "sprt", n: 420, alpha: 0.05, beta: 0.2, p1: 6 / 7, pilotN: 30 })!;
    expect(sprt.first).toBe(0.8);
    expect(targetSearch({ kind: "sprt", n: 200, alpha: 0.05, beta: 0.2, p1: 0.6 })).toBeNull();
    expect(runAchievedJob({ kind: "targets", plan: { kind: "sprt", n: 420, alpha: 0.05, beta: 0.2, p1: 6 / 7, pilotN: 30 } })).toEqual({ kind: "targets", search: sprt });
  });

  it("a replication planned from both pre-registered tests needs 470 seeds at 80% and achieves 80% only when planned for 90%", () => {
    const pre = SELECTION_TESTS.filter((x) => x.id === "prereg" || x.id === "powered");
    const [w, l] = [pre.reduce((a, x) => a + x.rescued, 0), pre.reduce((a, x) => a + x.lost, 0)];
    expect([w, l]).toEqual([20, 4]);
    const r = targetSearch({ kind: "sign", n: 420, alpha: 0.05, rescue: w / 600, loss: l / 600, pilotN: 600 })!;
    expect(r.rows.map((x) => `${x.n}:${Math.round(1000 * x.achieved!) / 10}`)).toEqual(["470:73.9", "520:78", "600:83.9", "720:88.5"]);
    expect(r.first).toBe(0.9);
  }, 60_000);

  it("the planned power joins the fingerprint only when present, and is checked", () => {
    const base = { ...emptyPrereg(), hypothesis: "h", test: "t", sampleSize: "s", decisionRule: "d" };
    const plan: PreregPlan = { kind: "sign", n: 530, alpha: 0.05, rescue: 6 / 180, loss: 1 / 180 };
    expect(preregFingerprint({ ...base, plan: { ...plan, target: 0.9 } })).not.toBe(preregFingerprint({ ...base, plan }));
    expect(validPrereg({ ...base, plan: { ...plan, target: 0.9 } })!.plan).toEqual({ ...plan, target: 0.9 });
    for (const bad of [0.4, 1]) expect(validPrereg({ ...base, plan: { ...plan, target: bad } })).toBeNull();
    expect(validPrereg({ ...base, plan: { kind: "sprt", n: 200, alpha: 0.05, beta: 0.1, p1: 0.6, target: 0.9 } as PreregPlan })).toBeNull();
  });
});

describe("guarding a replication plan against the winner's curse", () => {
  it("shrinks the rescue share toward one half as if 2a more disagreements had split evenly", () => {
    const s = shrinkEvidence({ id: "pool", rescued: 20, lost: 4, seeds: 600 }, 4);
    // (20 + 4) / (24 + 8) = 0.75, keeping 24 disagreements
    expect(s.share).toBe(0.75);
    expect([s.rescued, s.lost, s.seeds, s.id]).toEqual([18, 6, 600, "pool-shrunk"]);
    expect(shrinkEvidence({ id: "x", rescued: 5, lost: 5, seeds: 100 }, 10).share).toBe(0.5);
  });

  it("judges 470 and 600 seeds under each piece of evidence, exactly", () => {
    const pool = { id: "pool", rescued: 20, lost: 4, seeds: 600 };
    const rows = replicationGuard([pool, { id: "prereg", rescued: 6, lost: 1, seeds: 180 }, { id: "powered", rescued: 14, lost: 3, seeds: 420 }, shrinkEvidence(pool, 4, "shrunk")], [470, 600]);
    expect(rows.map((r) => `${r.id}:${r.need}:${Math.round(1000 * r.powerAt[0]) / 10}:${Math.round(1000 * r.powerAt[1]) / 10}`)).toEqual(["pool:470:81:90.4", "prereg:420:86.2:93.9", "powered:490:78.6:88.5", "shrunk:850:51.3:63.2"]);
    expect(rows[0].powerAt[0]).toBeCloseTo(signTestPower(470, 20 / 600, 4 / 600), 12);
  });

  it("sweeps the shrinkage strength: none gives the pool's power, and every step down discounts it further", () => {
    const pool = { id: "pool", rescued: 20, lost: 4, seeds: 600 };
    const sw = shrinkSweep(pool, [470, 600]);
    expect(sw.map((x) => x.a)).toEqual(SHRINK_STRENGTHS);
    expect(sw[0].powerAt[0]).toBeCloseTo(signTestPower(470, 20 / 600, 4 / 600), 12);
    expect(sw[0].need).toBe(470);
    const at4 = sw.find((x) => x.a === 4)!;
    expect([at4.need, Math.round(1000 * at4.powerAt[0]) / 10, Math.round(1000 * at4.powerAt[1]) / 10]).toEqual([850, 51.3, 63.2]);
    // the seeds-needed chart: the same discount read as replication size
    expect(sw.map((x) => x.need)).toEqual([470, 550, 650, 850, 1060, 1300, 1870, 2540]);
    // the replication's own share (16 of 22) sits nearest the pool shrunk with a = 6
    const near = sw.reduce((b, x) => (Math.abs(x.share - 16 / 22) < Math.abs(b.share - 16 / 22) ? x : b), sw[0]);
    expect([near.a, Math.round(1000 * near.powerAt[1]) / 10]).toEqual([6, 51.5]);
    for (let i = 1; i < sw.length; i++) {
      expect(sw[i].share).toBeLessThan(sw[i - 1].share);
      expect(sw[i].powerAt[0]).toBeLessThan(sw[i - 1].powerAt[0]);
      expect(sw[i].powerAt[1]).toBeGreaterThan(sw[i].powerAt[0]);
    }
  });
});

describe("the planned power where the plan is shown", () => {
  it("is the recorded target, 80% by default, or 1 − β for a sequential plan", () => {
    expect(sizedFor({ kind: "sign", n: 530, alpha: 0.05, target: 0.9 })).toBe(0.9);
    expect(sizedFor({ kind: "ratio", n: 32, alpha: 0.05 })).toBe(0.8);
    expect(sizedFor({ kind: "sprt", n: 200, alpha: 0.05, beta: 0.1, p1: 0.6 })).toBe(0.9);
    const filled = { ...emptyPrereg(), hypothesis: "h", test: "t", sampleSize: "s", decisionRule: "d" };
    const rows = familyReport([
      { id: "a", name: "a", prereg: lockPrereg({ ...filled, plan: { kind: "sign", n: 530, alpha: 0.05, rescue: 6 / 180, loss: 1 / 180, target: 0.9 } }, "", 1) },
      { id: "b", name: "b", prereg: emptyPrereg() },
    ]);
    expect(rows.map((r) => r.sizedFor)).toEqual([0.9, null]);
  });

  it("the single-plan worker job returns the cached achieved power", () => {
    const plan: PreregPlan = { kind: "sign", n: 420, alpha: 0.05, rescue: 6 / 180, loss: 1 / 180, pilotN: 180 };
    expect(runAchievedJob({ kind: "single", plan })).toEqual({ kind: "single", achieved: planAchieved(plan) });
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

describe("after the failed replication: a pooled description and the next design", () => {
  it("the incomplete beta function and its quantile match hand values", () => {
    expect(lnGamma(5)).toBeCloseTo(Math.log(24), 12);
    expect(lnGamma(0.5)).toBeCloseTo(0.5 * Math.log(Math.PI), 12);
    // I_0.5(2, 3) = 11/16; Beta(1, 1) is uniform; Beta(a, a) is symmetric about 1/2
    expect(betaCdf(0.5, 2, 3)).toBeCloseTo(11 / 16, 12);
    expect(betaCdf(0.3, 1, 1)).toBeCloseTo(0.3, 12);
    expect(betaCdf(0.4, 7, 7) + betaCdf(0.6, 7, 7)).toBeCloseTo(1, 12);
    // Beta(2, 1) has CDF x²
    expect(betaQuantile(0.25, 2, 1)).toBeCloseTo(0.5, 10);
    expect(betaQuantile(0.5, 3, 3)).toBeCloseTo(0.5, 10);
  });

  it("the three pre-registered tower tests pooled: 36 rescues and 10 losses, share 0.771 [0.643, 0.877]", () => {
    const three = SELECTION_TESTS.filter((x) => x.id === "prereg" || x.id === "powered" || x.id === "replication");
    const p = pooledShare(three);
    expect([p.rescued, p.lost]).toEqual([36, 10]);
    expect([p.mean, p.lo, p.hi].map((x) => Math.round(1000 * x) / 1000)).toEqual([0.771, 0.643, 0.877]);
    expect(betaCdf(p.lo, 37, 11)).toBeCloseTo(0.025, 9);
    expect(betaCdf(p.hi, 37, 11)).toBeCloseTo(0.975, 9);
  });

  it("the sequential test's operating characteristics: its power agrees with sprtPower, the endings add to one, and a simulation agrees", () => {
    const op = sprtOperating(0.74, 0.74, 37);
    expect(op.effect).toBeCloseTo(sprtPower(0.74, 0.74, 37), 12);
    expect(op.effect + op.none + op.undecided).toBeCloseTo(1, 12);
    const rng = mulberry32(55);
    const up = Math.log(0.8 / 0.05),
      down = Math.log(0.2 / 0.95);
    let effect = 0,
      looked = 0;
    const runs = 20000;
    for (let r = 0; r < runs; r++) {
      let llr = 0;
      for (let k = 1; k <= 37; k++) {
        looked++;
        llr += rng() < 0.74 ? Math.log(2 * 0.74) : Math.log(2 * 0.26);
        if (llr >= up - 1e-12) {
          effect++;
          break;
        }
        if (llr <= down + 1e-12) break;
      }
    }
    expect(Math.abs(effect / runs - op.effect)).toBeLessThan(0.01);
    expect(Math.abs(looked / runs - op.expected)).toBeLessThan(0.3);
  });

  it("the next replication at a = 4: a fixed test of 950 seeds against a sequential one that runs 459 on average", () => {
    const nr = nextReplication({ id: "all", rescued: 36, lost: 10, seeds: 1200 }, 4)!;
    expect([nr.n, nr.maxDecisive, Math.round(1000 * nr.p1) / 1000]).toEqual([950, 37, 0.741]);
    const row = (id: string) => nr.truths.find((x) => x.id === id)!;
    const r1 = (x: number) => Math.round(1000 * x) / 10;
    expect([r1(row("shrunk").fixedPass), r1(row("shrunk").sprt.effect), r1(row("shrunk").sprt.undecided), Math.round(row("shrunk").sprtSeeds)]).toEqual([80.2, 77.7, 6.7, 459]);
    expect([r1(row("pooled").fixedPass), r1(row("pooled").sprt.effect), Math.round(row("pooled").sprtSeeds)]).toEqual([92.2, 89.4, 408]);
    expect([r1(row("none").fixedPass), r1(row("none").sprt.effect), Math.round(row("none").sprtSeeds)]).toEqual([1.7, 3.9, 304]);
    // with no shrinkage the evidence and the shrunken truth coincide
    const n0 = nextReplication({ id: "all", rescued: 36, lost: 10, seeds: 1200 }, 0)!;
    expect([n0.n, n0.truths[0].fixedPass]).toEqual([690, n0.truths[1].fixedPass]);
  });
});

describe("the sequential replication's cap", () => {
  it("a larger cap buys power for few extra seeds: 77.7% at 37 disagreements, 81.4% at 48, and the false alarm stays near 4%", () => {
    const c = sprtCapCurve({ id: "all", rescued: 36, lost: 10, seeds: 1200 }, 4)!;
    expect(c.map((x) => x.cap)).toEqual([...SPRT_CAPS.slice(0, 5), 37, ...SPRT_CAPS.slice(5)]);
    const r1 = (x: number) => Math.round(1000 * x) / 10;
    expect(c.map((x) => `${x.cap}:${r1(x.power)}:${Math.round(x.seeds)}`)).toEqual(["8:9.1:202", "12:23:280", "16:42.6:339", "24:63.1:411", "32:73.6:446", "37:77.7:459", "48:81.4:472", "64:83.2:479", "96:83.8:480"]);
    for (let i = 1; i < c.length; i++) {
      expect(c[i].power).toBeGreaterThan(c[i - 1].power);
      expect(c[i].undecided).toBeLessThan(c[i - 1].undecided);
    }
    expect(Math.max(...c.map((x) => x.alarm))).toBeLessThan(0.05);
    // the planned cap's row is the comparison's sequential test
    const nr = nextReplication({ id: "all", rescued: 36, lost: 10, seeds: 1200 }, 4)!;
    expect(c.find((x) => x.cap === 37)!.power).toBeCloseTo(nr.truths[0].sprt.effect, 12);
  });
});

describe("after the sequential pass: an estimate corrected for stopping early, and the budget of the tries", () => {
  it("8 straight rescues: the median-unbiased share solves p⁸ = 1/2, and the interval p⁸ = 0.025 and 0.975", () => {
    const e = sprtStopEstimate(40 / 54, "effect", 8);
    expect(e.estimate).toBeCloseTo(0.5 ** (1 / 8), 9);
    expect(e.lo).toBeCloseTo(0.025 ** (1 / 8), 9);
    expect(e.hi).toBeCloseTo(0.975 ** (1 / 8), 9);
    // a later stop for an effect is less extreme, so its estimate is lower
    expect(sprtStopEstimate(40 / 54, "effect", 12).estimate).toBeLessThan(e.estimate);
    // a stop for no effect pulls the estimate below 1/2
    expect(sprtStopEstimate(40 / 54, "none", 6).estimate).toBeLessThan(0.5);
  });

  it("an SPRT that ends undecided still gets an interval, ordered by its wins at the cap, and the estimate is median-unbiased in simulation", () => {
    const cap = 37;
    const mid = sprtStopEstimate(40 / 54, "undecided", cap, 0.05, 0.2, 22);
    expect(mid.lo).toBeLessThan(mid.estimate);
    expect(mid.estimate).toBeLessThan(mid.hi);
    // more wins at the cap rank the run higher, so the estimate rises
    expect(sprtStopEstimate(40 / 54, "undecided", cap, 0.05, 0.2, 25).estimate).toBeGreaterThan(mid.estimate);
    // an undecided run lies between any stop for no effect and any stop for an effect
    // (22 wins is the fewest an undecided run can have at 37, so it ties with a stop for no effect at the cap)
    expect(mid.estimate).toBeGreaterThanOrEqual(sprtStopEstimate(40 / 54, "none", cap).estimate);
    expect(mid.estimate).toBeGreaterThan(sprtStopEstimate(40 / 54, "none", 20).estimate);
    expect(mid.estimate).toBeLessThan(sprtStopEstimate(40 / 54, "effect", cap).estimate);
    // the corrected estimate falls below the truth about half the time; the naive share does not
    for (const pTrue of [0.5, 0.6, 0.74]) {
      const c = stopEstimateCheck(40 / 54, cap, pTrue, 2000);
      expect(c.runs).toBe(2000);
      expect(Math.abs(c.below - 0.5)).toBeLessThan(0.1);
      expect(Math.abs(c.naiveBelow - 0.5)).toBeGreaterThan(Math.abs(c.below - 0.5));
      expect(c.cover).toBeGreaterThan(0.93);
    }
    // seeded: the same call gives the same numbers
    expect(stopEstimateCheck(40 / 54, cap, 0.6, 500)).toEqual(stopEstimateCheck(40 / 54, cap, 0.6, 500));
  });

  it("across true shares the corrected estimate is closer to median-unbiased than the naive share at most of them, and the interval never covers less than 95%", () => {
    const c = stopEstimateCurve(40 / 54, 37);
    expect(c.map((x) => x.share)).toEqual(COVERAGE_SHARES);
    const off = (x: number) => Math.abs(x - 0.5);
    expect(c.filter((x) => off(x.below) < off(x.naiveBelow)).length).toBeGreaterThanOrEqual(7);
    for (const x of c) expect(x.cover).toBeGreaterThanOrEqual(0.95);
    // within 5 points of half from no effect up to the alternative, then pushed off by the few ways a run can end
    for (const x of c.filter((y) => y.share <= 0.75)) expect(off(x.below)).toBeLessThanOrEqual(0.055);
    expect(off(c.find((x) => x.share === 0.85)!.below)).toBeGreaterThan(0.15);
    // each share has its own seed, so a point does not depend on which others are run
    expect(stopEstimateCurve(40 / 54, 37, [0.5, 0.55])[1]).toEqual(c[1]);
  });

  it("four tries at their own 5%: up to 10.9% that one passes by chance, and none passes an even share of 2.5% one way", () => {
    const b = sequenceBudget([
      { id: "prereg", kind: "fixed", rescued: 6, lost: 1 },
      { id: "powered", kind: "fixed", rescued: 14, lost: 3 },
      { id: "replication", kind: "fixed", rescued: 16, lost: 6 },
      { id: "sequential", kind: "sprt", rescued: 8, lost: 0, looks: Array(8).fill(1), p1: 40 / 54, maxDecisive: 37 },
    ]);
    expect(b.share).toBeCloseTo(0.00625, 12);
    expect(b.rows.map((x) => `${x.id}:${x.passOwn ? 1 : 0}:${x.passSplit === null ? "?" : x.passSplit ? 1 : 0}:${Math.round(1000 * x.anyPass) / 10}`)).toEqual(["prereg:0:0:2.5", "powered:1:0:4.9", "replication:0:0:7.3", "sequential:1:?:10.9"]);
    expect(b.rows[3].anyPass).toBeCloseTo(1 - 0.975 ** 3 * (1 - sprtOperating(40 / 54, 0.5, 37).effect), 12);
    // the powered test's p just misses its 1.25% two-sided share; the stricter sequential bound needs 13 rescues in a row
    expect(signTestP(14, 3)).toBeGreaterThan(0.0125);
    expect(sequentialSignTest(Array(12).fill(1), 40 / 54, 0.00625).decision).toBe("undecided");
    expect(sequentialSignTest(Array(13).fill(1), 40 / 54, 0.00625).decision).toBe("effect");
  });
});
