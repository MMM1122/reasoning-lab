import { describe, expect, it } from "vitest";
import { registeredReport, validPrereg, type Prereg } from "@/lib/persistence/prereg";
import { decodeShare, encodeShare, toSharedEntry } from "@/lib/persistence/share";
import { signTestP } from "@/lib/statistics/power";
import { emptyPrereg, fnv1a, lockPrereg, preregComplete, preregFingerprint, preregStatus, ratioTestPlan, resultsOpen, signTestPlan } from "@/lib/persistence/prereg";
import { round } from "@/lib/statistics/stats";

const filled = { hypothesis: "The rule solves more", test: "Sign test on seeds 361–780", sampleSize: "420", decisionRule: "p < 0.05 and wins > losses" };

describe("the notebook's pre-registration", () => {
  it("can be locked only once all four fields are filled, and results open only after locking", () => {
    const p = emptyPrereg();
    expect(preregComplete(p)).toBe(false);
    expect(preregStatus(p)).toBe("draft");
    expect(resultsOpen(p)).toBe(false);
    expect(resultsOpen(undefined)).toBe(true);
    const q = { ...p, ...filled };
    expect(preregComplete(q)).toBe(true);
    const l = lockPrereg(q, "", 1000);
    expect(l.lockedAt).toBe(1000);
    expect(preregStatus(l)).toBe("locked");
    expect(resultsOpen(l)).toBe(true);
    // locking again changes nothing
    expect(lockPrereg(l, "results", 2000)).toBe(l);
  });

  it("is marked late when results were already there, and altered when its text changes after locking", () => {
    expect(preregStatus(lockPrereg({ ...emptyPrereg(), ...filled }, "14 rescued, 3 lost"))).toBe("late");
    const l = lockPrereg({ ...emptyPrereg(), ...filled }, "");
    expect(preregStatus({ ...l, sampleSize: "180" })).toBe("altered");
  });

  it("fingerprints are FNV-1a (published test vectors) and any edit changes them", () => {
    expect(fnv1a("")).toBe("811c9dc5");
    expect(fnv1a("a")).toBe("e40c292c");
    expect(fnv1a("foobar")).toBe("bf9cf968");
    expect(preregFingerprint(emptyPrereg())).not.toBe(preregFingerprint({ ...emptyPrereg(), hypothesis: "x" }));
    expect(preregFingerprint({ ...filled })).toBe(preregFingerprint({ ...filled }));
  });

  it("the calculator reproduces the lab's power numbers", () => {
    const s = signTestPlan(6, 1, 180);
    expect(round(s.powerAtPilot, 3)).toBe(0.315);
    expect(s.need).toBe(420);
    expect(signTestPlan(1, 1, 180).need).toBeNull();
    expect(ratioTestPlan(-0.1, 0.2)).toBe(32);
  });
});

describe("the registered report and shared pre-registrations", () => {
  const plan = { kind: "sign" as const, n: 420, alpha: 0.05 };
  const locked = (extra: Partial<Prereg> = {}) => lockPrereg({ ...emptyPrereg(), ...filled, plan, ...extra }, "", 1000);

  it("a structured plan joins the fingerprint, and plans without one keep their old print", () => {
    const base = { ...emptyPrereg(), ...filled };
    expect(preregFingerprint({ ...base, plan })).not.toBe(preregFingerprint(base));
    const l = locked();
    expect(preregStatus({ ...l, plan: { ...plan, n: 180 } })).toBe("altered");
    // the outcome is entered after locking and does not alter it
    expect(preregStatus({ ...l, outcome: { kind: "sign", wins: 14, losses: 3, n: 420 } })).toBe("locked");
  });

  it("checks the sample, the test and the outcome against the plan", () => {
    expect(registeredReport(locked())).toBeNull();
    expect(registeredReport({ ...emptyPrereg(), ...filled, outcome: { kind: "sign", wins: 14, losses: 3, n: 420 } })).toBeNull();
    const powered = registeredReport({ ...locked(), outcome: { kind: "sign", wins: 14, losses: 3, n: 420 } })!;
    expect(powered).toMatchObject({ sizeReached: true, testAsPlanned: true, verdict: "support" });
    expect(powered.p).toBeCloseTo(signTestP(14, 3), 12);
    expect(registeredReport({ ...locked(), outcome: { kind: "sign", wins: 6, losses: 1, n: 180 } })).toMatchObject({ sizeReached: false, verdict: "inconclusive" });
    expect(registeredReport({ ...locked(), outcome: { kind: "sign", wins: 2, losses: 15, n: 420 } })!.verdict).toBe("against");
    const ratio = registeredReport({ ...locked(), outcome: { kind: "ratio", ratio: 0.928, lo: 0.88, hi: 0.97, n: 25 } })!;
    expect(ratio).toMatchObject({ sizeReached: false, testAsPlanned: false, verdict: "support" });
    expect(registeredReport({ ...locked(), outcome: { kind: "ratio", ratio: 1.1, lo: 1.02, hi: 1.2, n: 500 } })!.verdict).toBe("against");
    const noPlan = lockPrereg({ ...emptyPrereg(), ...filled }, "");
    expect(registeredReport({ ...noPlan, outcome: { kind: "ratio", ratio: 0.97, lo: 0.9, hi: 1.04, n: 30 } })).toMatchObject({ sizeReached: null, testAsPlanned: null, verdict: "inconclusive" });
  });

  it("validates pre-registrations from links and files, refusing malformed ones", () => {
    const l = { ...locked(), outcome: { kind: "sign" as const, wins: 14, losses: 3, n: 420 } };
    expect(validPrereg(JSON.parse(JSON.stringify(l)))).toEqual(l);
    expect(validPrereg({ ...l, fingerprint: "nothex!!" })).toBeNull();
    expect(validPrereg({ ...l, lockedAt: "yesterday" })).toBeNull();
    expect(validPrereg({ ...l, plan: { kind: "t", n: 1, alpha: 0.05 } })).toBeNull();
    expect(validPrereg({ ...l, outcome: { kind: "sign", wins: "x", losses: 1, n: 2 } })).toBeNull();
    expect(validPrereg({ ...l, hypothesis: 3 })).toBeNull();
    expect(validPrereg(null)).toBeNull();
    // unknown keys are dropped
    expect(Object.keys(validPrereg({ ...emptyPrereg(), extra: 1 })!)).toEqual(["hypothesis", "test", "sampleSize", "decisionRule"]);
  });

  it("travels in a share link with its lock, and a link with a damaged one is refused", () => {
    const l = locked();
    const entry = toSharedEntry({ name: "Powered test", module: "meta-reasoning", prereg: l });
    const back = decodeShare(encodeShare({ v: 1, entry }), ["meta-reasoning"])!;
    expect(back.v === 1 && back.entry.prereg).toEqual(l);
    expect(back.v === 1 && preregStatus(back.entry.prereg!)).toBe("locked");
    const tampered = toSharedEntry({ name: "Powered test", module: "meta-reasoning", prereg: { ...l, sampleSize: "180" } });
    const t2 = decodeShare(encodeShare({ v: 1, entry: tampered }), ["meta-reasoning"])!;
    expect(t2.v === 1 && preregStatus(t2.entry.prereg!)).toBe("altered");
    const broken = { ...entry, prereg: { ...l, fingerprint: 42 } } as unknown as typeof entry;
    expect(decodeShare(encodeShare({ v: 1, entry: broken }), ["meta-reasoning"])).toBeNull();
    // entries without one are unchanged
    expect("prereg" in toSharedEntry({ name: "x", module: "search" })).toBe(false);
  });
});

