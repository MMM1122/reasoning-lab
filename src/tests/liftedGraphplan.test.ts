import { describe, expect, it } from "vitest";
import { firstDifference, groundGraphPlan, liftedGraphPlan } from "@/lib/algorithms/liftedGraphplan";
import { graphPlan } from "@/lib/algorithms/graphplan";
import { blocksDomain, gripperDomain, groundReachable, packageDeliverySchemas, roadDeliveryDomain, toProblem, type Domain } from "@/lib/algorithms/schemas";
import { sussmanSchemas } from "@/lib/algorithms/liftedPop";
import { apply, satisfiesGoal } from "@/lib/algorithms/planning";
import { QUESTIONS } from "@/data/questions/bank";

const domains: [string, () => Domain][] = [
  ["Sussman", sussmanSchemas],
  ["blocks 3", () => blocksDomain(3)],
  ["blocks 4", () => blocksDomain(4)],
  ["gripper 2", () => gripperDomain(2)],
  ["road 3/1/2", () => roadDeliveryDomain(3, 1, 2)],
  ["package delivery", packageDeliverySchemas],
];

/** Run a layered plan step by step, checking every action's preconditions hold when its step starts. */
function runsToGoal(d: Domain, plan: { pre: string[]; add: string[]; del: string[]; name: string }[][]) {
  let state = new Set(d.init);
  for (const step of plan) {
    for (const a of step) if (!a.pre.every((p) => state.has(p))) return false;
    for (const a of step) state = apply(state, a);
  }
  return satisfiesGoal(state, d.goal);
}

describe("lifted GraphPlan", () => {
  it.each(domains)("builds the same planning graph as ground GraphPlan over reachable actions (%s)", (_, make) => {
    const d = make();
    const lifted = liftedGraphPlan(d);
    const ground = graphPlan(toProblem(d));
    expect(firstDifference(lifted.levels, ground.levels)).toBeNull();
    expect(lifted.goalLevel).toBe(ground.goalLevel);
    expect(lifted.plan?.length).toBe(ground.plan?.length);
  });

  it.each(domains)("returns a layered plan that reaches the goal (%s)", (_, make) => {
    const d = make();
    const r = liftedGraphPlan(d);
    expect(r.plan).not.toBeNull();
    expect(runsToGoal(d, r.plan!)).toBe(true);
  });

  it("needs three parallel steps for the Sussman anomaly, and gets them at the first mutex-free goal layer", () => {
    const r = liftedGraphPlan(sussmanSchemas());
    expect(r.plan!.length).toBe(3);
    expect(r.goalLevel).toBe(3);
    // planning-14: matching the schemas against P0 yields 3 real actions and 5 no-ops; grounding makes 18
    expect(r.levels[0].actions.filter((a) => !a.noop).map((a) => a.name).sort()).toEqual(["FromTable(B, C)", "Move(C, A, B)", "ToTable(C, A)"]);
    expect(r.levels[0].actions.filter((a) => a.noop)).toHaveLength(5);
    expect(QUESTIONS.find((q) => q.id === "planning-14")!.answer).toBe(r.levels[0].actions.filter((a) => !a.noop).length);
    expect(groundGraphPlan(sussmanSchemas()).groundActions).toBe(18);
    expect(r.plan!.flat().map((a) => a.name)).toEqual(["ToTable(C, A)", "FromTable(B, C)", "FromTable(A, B)"]);
  });

  it("instantiates at least every action in the graph (plus some whose preconditions are mutex), never more than reachability grounding", () => {
    for (const [, make] of domains) {
      const d = make();
      const r = liftedGraphPlan(d);
      const inGraph = new Set(r.levels.flatMap((l) => l.actions.filter((a) => !a.noop).map((a) => a.name)));
      expect(r.instantiated).toBeGreaterThanOrEqual(inGraph.size);
      expect(r.instantiated).toBeLessThanOrEqual(groundReachable(d).actions.length);
    }
  });

  it("counts its work per action layer, and the ground version counts grounding plus one scan per layer", () => {
    const d = blocksDomain(4);
    const l = liftedGraphPlan(d);
    const g = groundGraphPlan(d);
    expect(l.layerWork.length).toBe(l.levels.length - 1);
    expect(l.layerWork.reduce((a, b) => a + b, 0)).toBe(l.work);
    expect(g.layerWork.every((w) => w === g.groundActions)).toBe(true);
    expect(g.work).toBe(g.groundingWork + g.groundActions * g.layerWork.length);
    expect(firstDifference(l.levels, g.levels)).toBeNull();
  });

  it("reports an unsolvable domain without a plan, like ground GraphPlan", () => {
    const d = { ...blocksDomain(3), goal: ["On(A,B)", "On(B,A)"] };
    const l = liftedGraphPlan(d);
    const g = graphPlan(toProblem(d));
    expect(l.plan).toBeNull();
    expect(g.plan).toBeNull();
    expect(l.leveledOff).toBe(true);
  });

  it("finds the first layer where two graphs differ", () => {
    const a = liftedGraphPlan(blocksDomain(3)).levels;
    const b = liftedGraphPlan({ ...blocksDomain(3), goal: ["On(A,B)"] }).levels;
    expect(firstDifference(a, a)).toBeNull();
    expect(firstDifference(a, a.slice(0, 2))).toEqual({ layer: 2, what: "depth" });
    expect(firstDifference(a, b)).toEqual({ layer: b.length - 1, what: "actions" });
  });
});
