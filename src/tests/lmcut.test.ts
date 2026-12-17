import { describe, expect, it } from "vitest";
import { hLmCut, lmCut } from "@/lib/algorithms/lmcut";
import { hPlus } from "@/lib/algorithms/relaxedHeuristics";
import { apply, hMax, plan, type PlanningProblem } from "@/lib/algorithms/planning";
import { blocksDomain, gripperDomain, liftedSuccessors, packageDeliverySchemas, roadDeliveryDomain, toProblem, type Domain } from "@/lib/algorithms/schemas";
import { sussmanSchemas } from "@/lib/algorithms/liftedPop";
import { mulberry32 } from "@/lib/random/rng";

const domains: [string, () => Domain][] = [
  ["Sussman", sussmanSchemas],
  ["blocks 4", () => blocksDomain(4)],
  ["gripper 3", () => gripperDomain(3)],
  ["road 4/2/2", () => roadDeliveryDomain(4, 2, 2)],
  ["package delivery", packageDeliverySchemas],
];

describe("LM-cut", () => {
  it("finds three unit cuts on the Sussman anomaly, where h_max says 2", () => {
    const d = sussmanSchemas();
    const p = toProblem(d);
    const r = lmCut(p, d.init);
    expect(r.h).toBe(3);
    expect(hMax(p, d.init)).toBe(2);
    expect(r.cuts.map((c) => c.cost)).toEqual([1, 1, 1]);
    expect(r.cuts.map((c) => c.actions)).toContainEqual(["FromTable(A, B)", "Move(A, C, B)"]);
    expect(r.cuts.map((c) => c.actions)).toContainEqual(["Move(C, A, B)", "ToTable(C, A)"]);
  });

  it("each cut is a disjunctive action landmark: removing its actions makes the goal relaxed-unreachable", () => {
    const d = blocksDomain(4);
    const p = toProblem(d);
    for (const cut of lmCut(p, d.init).cuts) {
      const without: PlanningProblem = { ...p, actions: p.actions.filter((a) => !cut.actions.includes(a.name)) };
      expect(hMax(without, d.init)).toBe(Infinity);
    }
  });

  it.each(domains)("lies between h_max and h⁺ on random-walk states (%s)", (_, make) => {
    const d = make();
    const p = toProblem(d);
    const rng = mulberry32(9);
    let s = new Set(d.init);
    for (let i = 0; i < 12; i++) {
      const lc = hLmCut(p, s);
      expect(lc).toBeGreaterThanOrEqual(hMax(p, s));
      expect(lc).toBeLessThanOrEqual(hPlus(p, s).h!);
      const acts = liftedSuccessors(d, s);
      s = apply(s, acts[Math.floor(rng() * acts.length)]);
    }
  });

  it.each(domains)("A* with it returns shortest plans (%s)", (_, make) => {
    const p = toProblem(make());
    expect(plan(p, "astar-lmcut").plan!.length).toBe(plan(p, "bfs").plan!.length);
  });

  it("guides A* far better than h_max on road 6/2/3: 18 expansions instead of 814", () => {
    const p = toProblem(roadDeliveryDomain(6, 2, 3));
    const lc = plan(p, "astar-lmcut");
    expect(lc.plan!.length).toBe(11);
    expect(lc.expanded).toBe(18);
    expect(plan(p, "astar-hmax").expanded).toBe(814);
  });

  it("gives ∞ for an unreachable goal and 0 at the goal", () => {
    const p: PlanningProblem = { name: "x", init: ["a"], goal: ["z"], actions: [{ name: "A", pre: ["a"], add: ["b"], del: [] }] };
    expect(hLmCut(p, p.init)).toBe(Infinity);
    const d = gripperDomain(2);
    expect(hLmCut(toProblem(d), d.goal)).toBe(0);
  });
});
