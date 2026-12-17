import { describe, expect, it } from "vitest";
import { hAdd, hAddCosts, hPlus, relevantFacts } from "@/lib/algorithms/relaxedHeuristics";
import { hMax, relaxedPlanningGraph, type PlanningProblem, type StripsAction } from "@/lib/algorithms/planning";
import { sampledAccuracy } from "@/lib/algorithms/heuristicAccuracy";
import { blocksDomain, gripperDomain, roadDeliveryDomain, toProblem } from "@/lib/algorithms/schemas";

const act = (name: string, pre: string[], add: string[], del: string[] = []): StripsAction => ({ name, pre, add, del });

/** One shared step p, then two goals that each need p: the textbook case where h_add double counts. */
const fork: PlanningProblem = {
  name: "fork",
  init: ["s"],
  goal: ["q", "r"],
  actions: [act("MakeP", ["s"], ["p"]), act("MakeQ", ["p"], ["q"]), act("MakeR", ["p"], ["r"]), act("Noise", ["s"], ["x"]), act("NoiseToo", ["x"], ["y"])],
};

describe("h_add and h⁺", () => {
  it("h_add counts the shared step once per goal; h⁺ counts it once (hand-calculated)", () => {
    const c = hAddCosts(fork, fork.init);
    expect(c.get("s")).toBe(0);
    expect(c.get("p")).toBe(1);
    expect(c.get("q")).toBe(2);
    expect(c.get("r")).toBe(2);
    expect(hAdd(fork, fork.init)).toBe(4);
    expect(hMax(fork, fork.init)).toBe(2);
    const hp = hPlus(fork, fork.init);
    expect(hp.h).toBe(3);
    expect(hp.plan.map((a) => a.name).sort()).toEqual(["MakeP", "MakeQ", "MakeR"]);
    expect(relaxedPlanningGraph(fork, fork.init).hAdd).toBe(4);
  });

  it("only relevant facts take part: Noise and NoiseToo can never help", () => {
    expect([...relevantFacts(fork)].sort()).toEqual(["p", "q", "r", "s"]);
  });

  it("an unreachable goal gives ∞ for both", () => {
    const p: PlanningProblem = { ...fork, goal: ["q", "z"] };
    expect(hAdd(p, p.init)).toBe(Infinity);
    expect(hPlus(p, p.init)).toMatchObject({ h: Infinity, unreachable: true });
  });

  it("reports a cap instead of a wrong value", () => {
    const d = roadDeliveryDomain(6, 2, 3);
    const r = hPlus(toProblem(d), d.init, 50);
    expect(r.h).toBeNull();
    expect(r.expanded).toBe(50);
  });

  it("on a tower of 4 blocks, h_add says 12, h⁺ says 4 (the true cost)", () => {
    const d = blocksDomain(4);
    const p = toProblem(d);
    expect(hAdd(p, d.init)).toBe(12);
    expect(hPlus(p, d.init).h).toBe(4);
  });
});

describe("accuracy on sampled states", () => {
  it("is reproducible for a seed, solves every state optimally and keeps admissible heuristics below h*", () => {
    const d = gripperDomain(3);
    const progress: number[] = [];
    const a = sampledAccuracy(d, { samples: 12, walkLength: 10, seed: 7 }, (done) => progress.push(done));
    const b = sampledAccuracy(d, { samples: 12, walkLength: 10, seed: 7 });
    expect(a.rows).toEqual(b.rows);
    expect(a.rows.length + a.unsolved + a.duplicates).toBe(12);
    expect(progress.at(-1)).toBe(a.rows.length + a.unsolved);
    for (let i = 1; i < a.rows.length; i++) expect(a.rows[i].remaining).toBeGreaterThanOrEqual(a.rows[i - 1].remaining);
    for (const r of a.rows) {
      expect(r.hmax).toBeLessThanOrEqual(r.remaining);
      expect(r.hlevel!).toBeLessThanOrEqual(r.remaining);
      expect(r.hplus!).toBeLessThanOrEqual(r.remaining);
      expect(r.hplus!).toBeGreaterThanOrEqual(r.hmax);
    }
    for (const k of ["hmax", "hlevel", "hplus"] as const) expect(a.summary.find((s) => s.key === k)!.overestimates).toBe(0);
    expect(sampledAccuracy(d, { samples: 12, walkLength: 10, seed: 8 }).rows).not.toEqual(a.rows);
  });

  it("counts states it could not find when the reachable space is small", () => {
    // Sussman-sized blocks world: 3 blocks have only 13 states
    const r = sampledAccuracy(blocksDomain(3), { samples: 40, walkLength: 6, seed: 1 });
    expect(r.duplicates).toBeGreaterThan(0);
    expect(r.rows.length).toBeLessThanOrEqual(13);
  });
});

describe("explaining one state's numbers", () => {
  it.each([
    ["blocks 4", () => blocksDomain(4)],
    ["gripper 3", () => gripperDomain(3)],
    ["road 4/2/2", () => roadDeliveryDomain(4, 2, 2)],
  ] as const)("agrees with every value in its accuracy row (%s)", async (_, make) => {
    const { heuristicAccuracy } = await import("@/lib/algorithms/heuristicAccuracy");
    const { explainState } = await import("@/lib/algorithms/explainHeuristics");
    const d = make();
    for (const row of heuristicAccuracy(d, { withLevel: false }).rows) {
      const ex = explainState(d, row.state);
      expect(ex.hmax).toBe(row.hmax);
      expect(ex.hadd).toBe(row.hadd);
      expect(ex.goals.reduce((s, g) => s + (g.addCost ?? 0), 0)).toBe(row.hadd);
      expect(ex.relaxedFirst.length).toBe(row.hffFirst);
      expect(ex.relaxedFF.length).toBe(row.hffFF);
      expect(ex.hplusPlan!.length).toBe(row.hplus);
      expect(ex.landmarks.length).toBe(row.hlm);
      expect(ex.hittingSet!.length).toBe(row.hlmhs);
      expect(Math.max(0, Math.ceil(ex.optimalValue - 1e-6))).toBe(row.hlmocp);
      expect(ex.lmcutValue).toBe(row.hlmcut);
      expect(ex.lmcut.reduce((s, c) => s + c.cost, 0)).toBe(row.hlmcut);
      expect(ex.pdbValue).toBe(row.hpdb);
      // the hitting set meets every landmark's achievers
      for (const l of ex.landmarks) expect(l.achievers.some((a) => ex.hittingSet!.includes(a))).toBe(true);
    }
  });
});
