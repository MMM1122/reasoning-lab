import { describe, expect, it } from "vitest";
import { marginTestSize, normalCdf, ratioPower, ratioTestSize, sequentialSignTest, signTestPower, sprtPower } from "@/lib/statistics/power";
import { emptyPrereg, familyReport, lockPrereg, marginBounds, reestimateInterim, reestimatedSize, outcomeFromRows, planPower, planSensitivity, sensitivityShort, preregFingerprint, preregStatus, ratioTestPlan, registeredReport, validPrereg, type Prereg, type PreregPlan } from "@/lib/persistence/prereg";
import { tourProgress } from "@/labs/notebook/ReportTour";
import type { NotebookEntry } from "@/store/notebook";
import { mulberry32 } from "@/lib/random/rng";

const filled = { hypothesis: "h", test: "t", sampleSize: "s", decisionRule: "d" };
const lockedWith = (plan: PreregPlan, outcome?: Prereg["outcome"]): Prereg => ({ ...lockPrereg({ ...emptyPrereg(), ...filled, plan }, "", 1000), outcome });

describe("power helpers for margins and sequential plans", () => {
  it("the normal CDF matches tabled values", () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 7);
    expect(normalCdf(1.959964)).toBeCloseTo(0.975, 6);
    expect(normalCdf(-1)).toBeCloseTo(0.158655, 6);
    expect(normalCdf(1.281552)).toBeCloseTo(0.9, 6);
  });

  it("a ratio test sized by the closed-form formula has at least 80% power, and about 50% at a quarter of the size", () => {
    const n = ratioTestSize(-0.1, 0.2);
    expect(ratioPower(-0.1, 0.2, n)).toBeGreaterThanOrEqual(0.8);
    expect(ratioPower(-0.1, 0.2, n - 1)).toBeLessThan(0.8);
    // at n = 8: 0.1 / (0.2 / √8) = 1.414 → Φ(1.414 − 1.96) = Φ(−0.546) ≈ 0.29
    expect(ratioPower(-0.1, 0.2, 8)).toBeCloseTo(normalCdf(0.1 / (0.2 / Math.sqrt(8)) - 1.959964), 12);
  });

  it("an equivalence test with no true difference needs n ≥ ((1.96 + 1.28)·σ / ln(1+m))², by hand 47 for σ = 0.2 and m = 10%", () => {
    // ln 1.1 = 0.09531; 3.2416 × 0.2 / 0.09531 = 6.802; 6.802² = 46.3 → 47
    expect(marginTestSize(0, 0.2, 0.1)).toBe(47);
    // at n = 100: d/se = 0.09531 / 0.02 = 4.766; 2·Φ(4.766 − 1.96) − 1 = 0.995
    expect(ratioPower(0, 0.2, 100, 0.1)).toBeCloseTo(0.995, 3);
  });

  it("the robot's pilot sits right at a 10% margin, so equivalence is out of reach while non-inferiority is easy", () => {
    // robot with 4 balls: pilot mean log ratio −0.095, SD 0.169; ln 1.1 = 0.0953
    expect(marginTestSize(-0.095, 0.169, 0.1, "equivalence")).toBe(400);
    expect(ratioPower(-0.095, 0.169, 400, 0.1, "equivalence")).toBeLessThan(0.55);
    expect(marginTestSize(-0.095, 0.169, 0.1, "noninferiority")).toBe(10);
    expect(ratioTestPlan(-0.095, 0.169)).toBe(25);
    expect(ratioTestPlan(-0.095, 0.169, 0.1, "noninferiority")).toBe(10);
  });

  it("the truncated SPRT's exact power agrees with a seeded simulation, holds its false-alarm rate near α, and the cap costs power", () => {
    const exact = sprtPower(0.6, 0.6, 200);
    const rng = mulberry32(41);
    let hits = 0;
    const runs = 4000;
    for (let i = 0; i < runs; i++) {
      const outs = Array.from({ length: 200 }, () => (rng() < 0.6 ? 1 : -1) as 1 | -1);
      if (sequentialSignTest(outs, 0.6).decision === "effect") hits++;
    }
    expect(Math.abs(hits / runs - exact)).toBeLessThan(0.025);
    expect(exact).toBeLessThan(0.8);
    expect(exact).toBeGreaterThan(0.7);
    expect(sprtPower(0.6, 0.5, 200)).toBeLessThan(0.05);
    expect(sprtPower(0.6, 0.6, 2000)).toBeGreaterThan(exact);
  });
});

describe("margins and planned power in registered reports", () => {
  const eq = { kind: "ratio" as const, n: 47, alpha: 0.05, meanLog: 0, sdLog: 0.2, margin: 0.1, marginKind: "equivalence" as const };
  const ni = { ...eq, n: 10, meanLog: -0.095, sdLog: 0.169, marginKind: "noninferiority" as const };

  it("the margin bounds are symmetric on the log scale", () => {
    const b = marginBounds(0.1);
    expect(b.lo).toBeCloseTo(1 / 1.1, 12);
    expect(Math.log(b.lo)).toBeCloseTo(-Math.log(b.hi), 12);
  });

  it("an equivalence plan concludes 'no effect' only when the whole interval is inside the margin", () => {
    const r = (lo: number, hi: number) => registeredReport(lockedWith(eq, { kind: "ratio", ratio: Math.sqrt(lo * hi), lo, hi, n: 47 }))!;
    expect([r(0.95, 1.04).verdict, r(0.95, 1.04).withinMargin]).toEqual(["no-effect", true]);
    // inside the margin and also below 1: a detected difference too small to matter
    expect(r(0.93, 0.98).verdict).toBe("no-effect");
    expect([r(0.88, 0.97).verdict, r(0.88, 0.97).withinMargin]).toEqual(["support", false]);
    expect(r(0.9, 1.12).verdict).toBe("inconclusive");
    expect(r(1.05, 1.2).verdict).toBe("against");
  });

  it("a non-inferiority plan separates 'better', 'not worse by more than the margin' and 'not shown'", () => {
    const r = (lo: number, hi: number) => registeredReport(lockedWith(ni, { kind: "ratio", ratio: Math.sqrt(lo * hi), lo, hi, n: 10 }))!;
    expect(r(0.85, 0.97).verdict).toBe("support");
    expect([r(0.92, 1.06).verdict, r(0.92, 1.06).withinMargin]).toEqual(["non-inferior", true]);
    expect([r(0.95, 1.15).verdict, r(0.95, 1.15).withinMargin]).toEqual(["inconclusive", false]);
    expect(r(1.12, 1.3).verdict).toBe("against");
  });

  it("reports the plan's power at the planned size and at the size used", () => {
    const sign = { kind: "sign" as const, n: 420, alpha: 0.05, rescue: 6 / 180, loss: 1 / 180 };
    expect(planPower(sign)).toBeCloseTo(signTestPower(420, 6 / 180, 1 / 180), 12);
    const r = registeredReport(lockedWith(sign, { kind: "sign", wins: 9, losses: 3, n: 200 }))!;
    expect(r.plannedPower).toBeGreaterThan(0.79);
    expect(r.powerUsed).toBeCloseTo(signTestPower(200, 6 / 180, 1 / 180), 12);
    expect(r.powerUsed!).toBeLessThan(r.plannedPower!);
    const ratio = { kind: "ratio" as const, n: 25, alpha: 0.05, meanLog: -0.0953, sdLog: 0.169 };
    expect(planPower(ratio)).toBeGreaterThanOrEqual(0.8);
    // plans written before the pilot was recorded have no planned power
    expect(planPower({ kind: "ratio", n: 25, alpha: 0.05 })).toBeNull();
    // a sequential plan's power is the chance of reaching the upper bound within the cap
    expect(planPower({ kind: "sprt", n: 200, alpha: 0.05, beta: 0.2, p1: 0.6 })).toBeCloseTo(sprtPower(0.6, 0.6, 200), 12);
    const rows = familyReport([{ id: "a", name: "a", prereg: lockedWith(sign, { kind: "sign", wins: 9, losses: 3, n: 200 }) }, { id: "b", name: "b", prereg: { ...emptyPrereg(), ...filled, plan: ratio } }]);
    expect(rows[0].plannedPower).toBeCloseTo(r.plannedPower!, 12);
    expect(rows[0].powerUsed).toBeCloseTo(r.powerUsed!, 12);
    // a draft with a plan already shows its planned power
    expect(rows[1].plannedPower).toBeCloseTo(planPower(ratio)!, 12);
  });

  it("the pilot and the margin join the fingerprint only when present, and are validated", () => {
    const bare = { kind: "ratio" as const, n: 25, alpha: 0.05 };
    const base = { ...emptyPrereg(), ...filled };
    // a bare plan keeps the print it had before these fields existed
    expect(preregFingerprint({ ...base, plan: bare })).toBe(preregFingerprint({ ...base, plan: { ...bare, margin: undefined } }));
    const l = lockedWith(eq);
    expect(preregStatus({ ...l, plan: { ...eq, margin: 0.2 } })).toBe("altered");
    expect(preregStatus({ ...l, plan: { ...eq, marginKind: "noninferiority" } })).toBe("altered");
    expect(preregStatus({ ...l, plan: { ...eq, meanLog: -0.1 } })).toBe("altered");
    expect(validPrereg(l)?.plan).toEqual(eq);
    expect(validPrereg({ ...l, plan: { ...eq, margin: -0.1 } })).toBeNull();
    expect(validPrereg({ ...l, plan: { ...eq, marginKind: "superiority" } })).toBeNull();
    expect(validPrereg({ ...l, plan: { ...eq, meanLog: "x" } })).toBeNull();
    const s = lockedWith({ kind: "sign", n: 420, alpha: 0.05, rescue: 0.03, loss: 0.01 });
    expect(validPrereg(s)?.plan).toEqual(s.plan);
  });
});

describe("the notebook's guided registered-report tour", () => {
  const entry = (id: string, createdAt: number, extra: Partial<NotebookEntry> = {}): NotebookEntry => ({ id, createdAt, updatedAt: createdAt, name: id, module: "notebook", researchQuestion: "", hypothesis: "", configuration: null, observations: "", results: "", interpretation: "", alternatives: "", nextExperiment: "", ...extra });
  const plan = { kind: "ratio" as const, n: 25, alpha: 0.05, meanLog: -0.095, sdLog: 0.169 };
  const saved = (createdAt: number) => entry("save", createdAt, { module: "planning", resultRows: [{ test: "powered", ratio: 0.928, lo: 0.88, hi: 0.97, n: 25, wins: 15, losses: 10 }] });

  it("ticks each step from what the notebook holds, on the newest pre-registered entry", () => {
    expect([...tourProgress([]).done]).toEqual([]);
    expect([...tourProgress([entry("a", 1, { prereg: emptyPrereg() })]).done]).toEqual(["start"]);
    const planned = { ...emptyPrereg(), ...filled, plan };
    expect([...tourProgress([entry("a", 1, { prereg: planned })]).done].sort()).toEqual(["pilot", "plan", "start"]);
    const locked = lockPrereg(planned, "", 5000);
    // a save from before the lock does not count as the test
    expect(tourProgress([entry("a", 1, { prereg: locked }), saved(4000)]).done.has("run")).toBe(false);
    expect(tourProgress([entry("a", 1, { prereg: locked }), saved(6000)]).done.has("run")).toBe(true);
    const filledOut = { ...locked, outcome: { kind: "ratio" as const, ratio: 0.928, lo: 0.88, hi: 0.97, n: 25 } };
    const all = tourProgress([entry("a", 1, { prereg: filledOut, results: "report" }), saved(6000)]);
    expect(all.done.size).toBe(7);
    expect(registeredReport(filledOut)?.verdict).toBe("support");
    expect(registeredReport(filledOut)?.sizeReached).toBe(true);
    // a newer pre-registered entry becomes the focus and starts over
    expect(tourProgress([entry("a", 1, { prereg: filledOut, results: "report" }), entry("b", 9, { prereg: emptyPrereg() })]).focus?.id).toBe("b");
  });
});

describe("the sensitivity of a plan: the smallest effect it had 80% power to detect", () => {
  it("matches hand calculations for ratio plans with and without a margin", () => {
    // no margin: exp(−(1.96 + 0.84) × 0.169 / √25) = exp(−0.0947) = 0.910
    const saving = planSensitivity({ kind: "ratio", n: 25, alpha: 0.05, meanLog: -0.095, sdLog: 0.169 })!;
    expect(saving.kind).toBe("saving");
    if (saving.kind === "saving") {
      expect(saving.ratio).toBeCloseTo(0.9097, 4);
      expect(ratioPower(Math.log(saving.ratio), 0.169, 25)).toBeCloseTo(0.8, 6);
    }
    // non-inferiority: exp(ln 1.1 − 2.8016 × 0.169 / √10) = exp(0.0953 − 0.1497) = 0.947
    const ni = planSensitivity({ kind: "ratio", n: 10, alpha: 0.05, meanLog: -0.095, sdLog: 0.169, margin: 0.1, marginKind: "noninferiority" })!;
    expect(ni.kind === "noninferior" && ni.ratio).toBeCloseTo(0.947, 3);
    // equivalence: the true ratios within which the plan still has 80% power, symmetric on the log scale
    const eqv = planSensitivity({ kind: "ratio", n: 100, alpha: 0.05, meanLog: 0, sdLog: 0.2, margin: 0.1, marginKind: "equivalence" })!;
    expect(eqv.kind).toBe("equivalent");
    if (eqv.kind === "equivalent") {
      expect(Math.log(eqv.lo)).toBeCloseTo(-Math.log(eqv.hi), 9);
      expect(ratioPower(Math.log(eqv.hi), 0.2, 100, 0.1, "equivalence")).toBeCloseTo(0.8, 6);
      expect(eqv.hi).toBeLessThan(1.1);
    }
    // a plan too small to reach 80% even with no difference has no sensitivity
    expect(planSensitivity({ kind: "ratio", n: 5, alpha: 0.05, meanLog: 0, sdLog: 0.2, margin: 0.1, marginKind: "equivalence" })).toBeNull();
    expect(planSensitivity({ kind: "ratio", n: 25, alpha: 0.05 })).toBeNull();
  });

  it("gives the win share a sign or sequential plan needs, above the planned share when the cap costs power", () => {
    const sign = planSensitivity({ kind: "sign", n: 420, alpha: 0.05, rescue: 6 / 180, loss: 1 / 180 })!;
    expect(sign.kind).toBe("share");
    if (sign.kind === "share") {
      const q = 7 / 180;
      expect(signTestPower(420, q * sign.share, q * (1 - sign.share))).toBeGreaterThanOrEqual(0.8);
      expect(signTestPower(420, q * (sign.share - 0.01), q * (1 - sign.share + 0.01))).toBeLessThan(0.8);
      // the plan was sized for 6/7 = 0.857, so it can detect a little less
      expect(sign.share).toBeLessThan(6 / 7);
    }
    const seq = planSensitivity({ kind: "sprt", n: 200, alpha: 0.05, beta: 0.2, p1: 0.6 })!;
    // with the cap at 200, a true share of 0.6 gives only 74% power, so 80% needs a higher share
    if (seq.kind === "share") {
      expect(seq.share).toBeGreaterThan(0.6);
      expect(sprtPower(0.6, seq.share, 200)).toBeCloseTo(0.8, 4);
    } else throw new Error("expected a share");
  });

  it("an inconclusive report carries the sensitivity at the size used", () => {
    const plan = { kind: "ratio" as const, n: 25, alpha: 0.05, meanLog: -0.095, sdLog: 0.169 };
    const r = registeredReport(lockedWith(plan, { kind: "ratio", ratio: 0.97, lo: 0.9, hi: 1.04, n: 16 }))!;
    expect(r.verdict).toBe("inconclusive");
    expect(r.sensitivity).toEqual(planSensitivity(plan, 16));
  });
});

describe("the registered-reports panel's detects column", () => {
  it("shows the sensitivity at the size used, or the planned one before an outcome, in a short form", () => {
    const plan = { kind: "ratio" as const, n: 25, alpha: 0.05, meanLog: -0.095, sdLog: 0.169 };
    const rows = familyReport([
      { id: "a", name: "a", prereg: lockedWith(plan, { kind: "ratio", ratio: 0.97, lo: 0.9, hi: 1.04, n: 16 }) },
      { id: "b", name: "b", prereg: { ...emptyPrereg(), ...filled, plan } },
      { id: "c", name: "c", prereg: { ...emptyPrereg(), ...filled } },
    ]);
    expect(rows[0].sensitivity).toEqual(planSensitivity(plan, 16));
    expect(rows[1].sensitivity).toEqual(planSensitivity(plan));
    expect(rows[2].sensitivity).toBeNull();
    expect(sensitivityShort(planSensitivity(plan)!)).toBe("≤ ×0.910");
    expect(sensitivityShort({ kind: "equivalent", lo: 0.95, hi: 1 / 0.95 })).toBe("×0.950–×1.053");
    expect(sensitivityShort({ kind: "share", share: 0.6234 })).toBe("≥ 0.623 wins");
  });
});

describe("a ratio plan that re-estimates its spread halfway", () => {
  const base: PreregPlan = { kind: "ratio", n: 58, alpha: 0.05, meanLog: 0.034, sdLog: 0.166, margin: 0.1, marginKind: "noninferiority" };
  const re: PreregPlan = { ...base, reestimate: true };
  const out = (n: number, hi: number, interimSdLog?: number): Prereg["outcome"] => ({ kind: "ratio", ratio: 1.0, lo: 0.95, hi, n, ...(interimSdLog === undefined ? {} : { interimSdLog }) });

  it("looks after half the planned instances and re-sizes with the pilot's mean and the interim SD, never below the interim", () => {
    expect(reestimateInterim(re)).toBe(29);
    expect(reestimatedSize(re, 0.166)).toBe(58);
    expect(reestimatedSize(re, 0.34)).toBe(marginTestSize(0.034, 0.34, 0.1, "noninferiority"));
    expect(reestimatedSize(re, 0.34)).toBe(242);
    // a smaller interim SD shrinks the plan, but not below the instances already used
    expect(reestimatedSize(re, 0.1)).toBe(29);
    expect(reestimatedSize({ kind: "sign", n: 10, alpha: 0.05 }, 0.2)).toBeNull();
  });

  it("joins the fingerprint only when set, and survives validation only with its pilot", () => {
    const plain = { ...emptyPrereg(), ...filled, plan: base };
    expect(preregFingerprint({ ...plain, plan: { ...base, reestimate: undefined } })).toBe(preregFingerprint(plain));
    expect(preregFingerprint({ ...plain, plan: re })).not.toBe(preregFingerprint(plain));
    expect(validPrereg({ ...plain, plan: re })!.plan).toEqual(re);
    expect(validPrereg({ ...plain, plan: { kind: "ratio", n: 58, alpha: 0.05, reestimate: true } })).toBeNull();
    expect(validPrereg({ ...plain, plan: { ...re, reestimate: "yes" } })).toBeNull();
    const locked = lockedWith(re, out(242, 1.04, 0.34));
    expect(validPrereg(locked)!.outcome).toEqual(out(242, 1.04, 0.34));
    expect(validPrereg({ ...locked, outcome: out(242, 1.04, -1) })).toBeNull();
    // the interim SD is part of the outcome, not of the locked text
    expect(preregStatus(lockedWith(re, out(100, 1.04, 0.2)))).toBe("locked");
  });

  it("the report checks the size the interim SD called for, and takes the power used under that SD", () => {
    const short = registeredReport(lockedWith(re, out(200, 1.04, 0.34)))!;
    expect([short.reestimatedN, short.sizeReached, short.verdict]).toEqual([242, false, "non-inferior"]);
    expect(short.powerUsed).toBeCloseTo(ratioPower(0.034, 0.34, 200, 0.1, "noninferiority"), 12);
    expect(short.plannedPower).toBeCloseTo(ratioPower(0.034, 0.166, 58, 0.1, "noninferiority"), 12);
    const full = registeredReport(lockedWith(re, out(242, 1.04, 0.34)))!;
    expect([full.reestimatedN, full.sizeReached]).toEqual([242, true]);
    expect(full.powerUsed!).toBeGreaterThanOrEqual(0.8);
    // no interim SD: the size cannot be checked
    const missing = registeredReport(lockedWith(re, out(58, 1.04)))!;
    expect([missing.reestimatedN, missing.sizeReached]).toEqual([null, null]);
    // a plan without re-estimation reports no re-estimated size and judges against its own n
    const fixed = registeredReport(lockedWith(base, out(58, 1.04, 0.34)))!;
    expect([fixed.reestimatedN, fixed.sizeReached]).toEqual([undefined, true]);
  });

  it("a cap bounds the re-estimated size, joins the fingerprint when set, and must cover the first size", () => {
    const capped: PreregPlan = { ...re, cap: 200 };
    expect(reestimatedSize(capped, 0.34)).toBe(200);
    expect(reestimatedSize(capped, 0.166)).toBe(58);
    const plain = { ...emptyPrereg(), ...filled, plan: re };
    expect(preregFingerprint({ ...plain, plan: capped })).not.toBe(preregFingerprint(plain));
    expect(validPrereg({ ...plain, plan: capped })!.plan).toEqual(capped);
    expect(validPrereg({ ...plain, plan: { ...re, cap: 40 } })).toBeNull();
    expect(validPrereg({ ...plain, plan: { ...re, cap: 200.5 } })).toBeNull();
    const r = registeredReport(lockedWith(capped, out(200, 1.04, 0.34)))!;
    expect([r.reestimatedN, r.sizeReached]).toEqual([200, true]);
  });

  it("a saved re-estimated test's rows fill the outcome with its interim SD", () => {
    const rows: Record<string, string | number>[] = [
      { test: "noninferiority-reestimated", ratio: 1.001, lo: 0.961, hi: 1.046, n: 200, interimSdLog: 0.34 },
      { test: "noninferiority-fixed", ratio: 1.053, lo: 0.988, hi: 1.135, n: 59 },
    ];
    expect(outcomeFromRows(rows, "ratio")).toEqual({ kind: "ratio", ratio: 1.001, lo: 0.961, hi: 1.046, n: 200, interimSdLog: 0.34 });
    expect(outcomeFromRows(rows.slice(1), "ratio")).toEqual({ kind: "ratio", ratio: 1.053, lo: 0.988, hi: 1.135, n: 59 });
  });
});
