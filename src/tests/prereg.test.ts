import { describe, expect, it } from "vitest";
import { familyReport, outcomeFromRows, parseLooks, registeredReport, validPrereg, type Prereg } from "@/lib/persistence/prereg";
import { sequentialSignTest } from "@/lib/statistics/power";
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

describe("sequential plans and outcomes read from saved experiments", () => {
  const base = { hypothesis: "h", test: "t", sampleSize: "s", decisionRule: "d" };
  const sprt = lockPrereg({ ...base, plan: { kind: "sprt", n: 420, alpha: 0.05, beta: 0.2, p1: 6 / 7 } }, "");

  it("parses looks, ignoring spaces and commas and refusing anything else", () => {
    expect(parseLooks("+ -,0+")).toEqual([1, -1, 0, 1]);
    expect(parseLooks("")).toEqual([]);
    expect(parseLooks("++x")).toBeNull();
  });

  it("checks that a sequential study stopped where its bounds said, and reads 'no effect' as its own verdict", () => {
    const stopRight = registeredReport({ ...sprt, outcome: { kind: "sprt", looks: "0++0+++++".slice(0, 8), n: 8 } })!;
    expect(stopRight).toMatchObject({ stopAt: 8, sizeReached: true, testAsPlanned: true, verdict: "support" });
    // two losses push the ratio below ln(0.2 / 0.95) ≈ −1.558: the plan says stop for no effect at look 2
    expect(registeredReport({ ...sprt, outcome: { kind: "sprt", looks: "--", n: 2 } })).toMatchObject({ stopAt: 2, sizeReached: true, verdict: "no-effect" });
    // never crossing a bound: the plan says run to its maximum
    const small = lockPrereg({ ...base, plan: { kind: "sprt", n: 4, alpha: 0.05, beta: 0.2, p1: 6 / 7 } }, "");
    expect(registeredReport({ ...small, outcome: { kind: "sprt", looks: "+-+0", n: 4 } })).toMatchObject({ stopAt: 4, sizeReached: true, verdict: "inconclusive" });
    expect(registeredReport({ ...small, outcome: { kind: "sprt", looks: "+-", n: 2 } })!.sizeReached).toBe(false);
    // looks against a fixed-size plan fall back to the sign test and mark the test as switched
    const fixed = lockPrereg({ ...base, plan: { kind: "sign", n: 420, alpha: 0.05 } }, "");
    expect(registeredReport({ ...fixed, outcome: { kind: "sprt", looks: "++++++", n: 6 } })).toMatchObject({ testAsPlanned: false, sizeReached: null, verdict: "support" });
    // the report agrees with the lab's own sequential test on the powered selection outcomes' pattern
    const outs = Array.from({ length: 300 }, (_, i) => (i % 13 === 0 ? 1 : i % 61 === 0 ? -1 : 0) as 1 | -1 | 0);
    const looks = outs.map((x) => (x === 1 ? "+" : x === -1 ? "-" : "0")).join("");
    const seq = sequentialSignTest(outs, 6 / 7);
    expect(registeredReport({ ...sprt, outcome: { kind: "sprt", looks, n: outs.length } })!.stopAt).toBe(seq.decision === "undecided" ? 420 : seq.stoppedAt);
  });

  it("the sequential plan joins the fingerprint and is validated", () => {
    expect(preregStatus({ ...sprt, plan: { kind: "sprt", n: 420, alpha: 0.05, beta: 0.2, p1: 0.8 } })).toBe("altered");
    expect(validPrereg(JSON.parse(JSON.stringify(sprt)))).toEqual(sprt);
    expect(validPrereg({ ...sprt, plan: { kind: "sprt", n: 420, alpha: 0.05, beta: 0.2, p1: 0.4 } })).toBeNull();
    expect(validPrereg({ ...sprt, outcome: { kind: "sprt", looks: "++?", n: 3 } })).toBeNull();
  });

  it("reads outcomes from saved result rows by kind", () => {
    const planning = [{ test: "powered", cell: "robot-4", ratio: 0.9279, lo: 0.8821, hi: 0.9722, n: 25, wins: 15, losses: 10 }];
    expect(outcomeFromRows(planning, "ratio")).toEqual({ kind: "ratio", ratio: 0.9279, lo: 0.8821, hi: 0.9722, n: 25 });
    expect(outcomeFromRows(planning, "sign")).toEqual({ kind: "sign", wins: 15, losses: 10, n: 25 });
    expect(outcomeFromRows(planning, "sprt")).toBeNull();
    const meta = [{ test: "powered", wins: 14, losses: 3, n: 420, looks: "0+0-" }];
    expect(outcomeFromRows(meta, "sprt")).toEqual({ kind: "sprt", looks: "0+0-", n: 4 });
    expect(outcomeFromRows([{ wins: "14", losses: 3, n: 420 }], "sign")).toBeNull();
    expect(outcomeFromRows(undefined, "sign")).toBeNull();
  });
});

describe("Holm's correction across the notebook's registered reports", () => {
  const base = { hypothesis: "h", test: "t", sampleSize: "s", decisionRule: "d" };
  const sign = (wins: number, losses: number, n: number) => ({ ...lockPrereg({ ...base }, ""), outcome: { kind: "sign" as const, wins, losses, n } });
  it("adjusts only locked reports with a p-value, and lists the rest", () => {
    const rows = familyReport([
      { id: "a", name: "powered", prereg: sign(14, 3, 420) },
      { id: "b", name: "prereg", prereg: sign(6, 1, 180) },
      { id: "c", name: "late", prereg: { ...lockPrereg({ ...base }, "already"), outcome: { kind: "sign", wins: 27, losses: 0, n: 414 } } },
      { id: "d", name: "ratio", prereg: { ...lockPrereg({ ...base }, ""), outcome: { kind: "ratio", ratio: 0.93, lo: 0.88, hi: 0.97, n: 25 } } },
      { id: "e", name: "draft", prereg: { ...base } },
      { id: "f", name: "plain" },
    ]);
    expect(rows.map((r) => r.name)).toEqual(["powered", "prereg", "late", "ratio", "draft"]);
    expect(rows[0].holm).toBeCloseTo(2 * signTestP(14, 3), 12);
    expect(rows[1].holm).toBeCloseTo(signTestP(6, 1), 12);
    expect(rows.map((r) => r.survives)).toEqual([true, false, false, false, false]);
    expect(rows.slice(2).map((r) => r.holm)).toEqual([null, null, null]);
    expect(rows.map((r) => r.status)).toEqual(["locked", "locked", "late", "locked", "draft"]);
    expect(rows[3].verdict).toBe("support");
  });
});

