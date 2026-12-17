import { describe, expect, it } from "vitest";
import { allLinearizations, findThreats, initialPartialPlan, partialOrderPlan, validLinearization, FINISH, START } from "@/lib/algorithms/pop";
import { blocksState, blocksWorld, keyAndDoor, packageDelivery, plan, robotNavigation, sussmanAnomaly, type PlanningProblem } from "@/lib/algorithms/planning";

const check = (problem: PlanningProblem) => {
  const r = partialOrderPlan(problem);
  expect(r.plan).not.toBeNull();
  expect(findThreats(r.plan!)).toHaveLength(0);
  expect(r.plan!.open).toHaveLength(0);
  // every linearization of the partial plan is a valid total-order plan
  const lins = allLinearizations(r.plan!);
  expect(lins.length).toBe(Math.min(r.linearizations, 200));
  for (const l of lins) expect(validLinearization(problem, l.map((s) => r.plan!.steps[s]))).toBe(true);
  return r;
};

describe("partial-order planning", () => {
  it("starts with START ≺ FINISH and the goals as open conditions", () => {
    const p = initialPartialPlan(sussmanAnomaly());
    expect(p.orderings).toEqual([[START, FINISH]]);
    expect(p.open.map((o) => o.cond)).toEqual(["On(A,B)", "On(B,C)"]);
  });

  it("solves the Sussman anomaly with three steps in the only valid order, resolving threats by ordering", () => {
    const r = check(sussmanAnomaly());
    expect(r.linearization!.map((a) => a.name)).toEqual(["Move(C, A, Table)", "Move(B, Table, C)", "Move(A, Table, B)"]);
    expect(r.linearizations).toBe(1);
    expect(r.plan!.history.some((h) => h.kind === "demote" || h.kind === "promote")).toBe(true);
  });

  it("leaves independent subgoals unordered (least commitment)", () => {
    // two separate towers: put A on B and C on D; the two moves do not interact
    const prob = blocksWorld(["A", "B", "C", "D"], blocksState({ A: "Table", B: "Table", C: "Table", D: "Table" }), ["On(A,B)", "On(C,D)"]);
    const r = check(prob);
    expect(r.plan!.steps.length - 2).toBe(2);
    expect(r.linearizations).toBe(2);
  });

  it("finds valid plans for the other presets, never shorter than the BFS optimum", () => {
    for (const prob of [keyAndDoor(), robotNavigation(), packageDelivery()]) {
      const r = check(prob);
      const opt = plan(prob, "bfs").plan!.length;
      expect(r.linearization!.length).toBeGreaterThanOrEqual(opt);
    }
  });

  it("reports failure on an unsolvable problem", () => {
    const prob: PlanningProblem = { name: "x", init: ["A"], goal: ["Z"], actions: [{ name: "a", pre: ["A"], add: ["B"], del: [] }] };
    const r = partialOrderPlan(prob);
    expect(r.plan).toBeNull();
    expect(r.truncated).toBe(false);
  });
});
