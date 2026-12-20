import { describe, expect, it } from "vitest";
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
