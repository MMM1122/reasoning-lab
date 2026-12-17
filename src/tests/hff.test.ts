import { describe, expect, it } from "vitest";
import { blocksDomain, gripperDomain, liftedHff, liftedHmax, liftedPlan, liftedRelaxedPlan, liftedSuccessors, packageDeliverySchemas, roadDeliveryDomain, toProblem, type Domain } from "@/lib/algorithms/schemas";
import { sussmanSchemas } from "@/lib/algorithms/liftedPop";
import { apply, hFF, hMax, plan, relaxedPlan, satisfiesGoal, simulatePlan, type RelaxedPlan } from "@/lib/algorithms/planning";
import { graphPlan } from "@/lib/algorithms/graphplan";
import { groundGraphPlan, liftedGraphPlan } from "@/lib/algorithms/liftedGraphplan";
import { mulberry32 } from "@/lib/random/rng";
import { QUESTIONS } from "@/data/questions/bank";

const domains: [string, () => Domain][] = [
  ["Sussman", sussmanSchemas],
  ["blocks 4", () => blocksDomain(4)],
  ["gripper 3", () => gripperDomain(3)],
  ["road 4/2/2", () => roadDeliveryDomain(4, 2, 2)],
  ["package delivery", packageDeliverySchemas],
];

function walkStates(d: Domain, steps = 10, walks = 3): Set<string>[] {
  const rng = mulberry32(11);
  const out: Set<string>[] = [];
  for (let w = 0; w < walks; w++) {
    let s = new Set(d.init);
    out.push(s);
    for (let i = 0; i < steps; i++) {
      const acts = liftedSuccessors(d, s);
      if (!acts.length) break;
      s = apply(s, acts[Math.floor(rng() * acts.length)]);
      out.push(s);
    }
  }
  return out;
}

/** Run a relaxed plan from the state with delete lists ignored: every precondition must hold in turn, and the goals at the end. */
function relaxedRunReaches(state: Set<string>, rp: RelaxedPlan, goal: string[]) {
  const facts = new Set(state);
  for (const a of rp.actions) {
    if (!a.pre.every((p) => facts.has(p))) return false;
    for (const f of a.add) facts.add(f);
  }
  return goal.every((g) => facts.has(g));
}

describe("the FF heuristic", () => {
  it.each(domains)("extracts relaxed plans that reach the goal, ground and lifted, never below h_max (%s)", (_, make) => {
    const d = make();
    const p = toProblem(d);
    for (const s of walkStates(d)) {
      const g = relaxedPlan(p, s);
      const l = liftedRelaxedPlan(d, s);
      const hm = hMax(p, s);
      expect(liftedHmax(d, s)).toBe(hm);
      if (!Number.isFinite(hm)) {
        expect(g.h).toBe(Infinity);
        expect(l.h).toBe(Infinity);
        continue;
      }
      expect(relaxedRunReaches(s, g, d.goal)).toBe(true);
      expect(relaxedRunReaches(s, l, d.goal)).toBe(true);
      expect(g.h).toBeGreaterThanOrEqual(hm);
      expect(l.h).toBeGreaterThanOrEqual(hm);
      expect(g.h === 0).toBe(satisfiesGoal(s, d.goal));
      expect(l.h === 0).toBe(satisfiesGoal(s, d.goal));
      expect(new Set(l.actions.map((a) => a.name)).size).toBe(l.h);
    }
  });

  it("can overestimate: reversing a tower of 4 blocks takes 4 moves, but h_FF says 5 (planning-15)", () => {
    const d = blocksDomain(4);
    const p = toProblem(d);
    expect(plan(p, "bfs").plan!.length).toBe(4);
    expect(hFF(p, d.init)).toBe(5);
    const l = liftedRelaxedPlan(d, d.init);
    expect(l.h).toBe(5);
    // Move(C, D, A) is chosen for Clear(D) and Move(C, D, B) for On(C,B): either alone would give Clear(D).
    expect(l.actions.map((a) => a.name)).toEqual(["ToTable(A, B)", "Move(B, C, A)", "Move(C, D, A)", "Move(C, D, B)", "FromTable(D, C)"]);
    expect(QUESTIONS.find((q) => q.id === "planning-15")!.answer).toBe(false);
  });

  it("so A* with h_FF can return a longer plan than A* with h_max", () => {
    const d = roadDeliveryDomain(6, 2, 3);
    const opt = liftedPlan(d, "astar-hmax").plan!;
    const ff = liftedPlan(d, "astar-hff").plan!;
    expect(opt.length).toBe(11);
    expect(ff.length).toBeGreaterThan(opt.length);
    for (const pl of [opt, ff]) expect(satisfiesGoal(new Set(simulatePlan(d.init, pl).at(-1)), d.goal)).toBe(true);
  });

  it.each(domains)("greedy and A* search on h_FF return valid plans, ground and lifted (%s)", (_, make) => {
    const d = make();
    const p = toProblem(d);
    for (const st of ["greedy-hff", "astar-hff"] as const) {
      for (const pl of [plan(p, st).plan!, liftedPlan(d, st).plan!]) expect(satisfiesGoal(new Set(simulatePlan(d.init, pl).at(-1)), d.goal)).toBe(true);
    }
    expect(liftedHff(d, d.init)).toBe(liftedRelaxedPlan(d, d.init).h);
  });
});

describe("mutex checks are counted", () => {
  it.each(domains)("the same number for the lifted and ground planning graphs, since the graphs are identical (%s)", (_, make) => {
    const d = make();
    const l = liftedGraphPlan(d);
    const g = groundGraphPlan(d);
    expect(l.mutexChecks).toBeGreaterThan(0);
    expect(l.mutexChecks).toBe(g.mutexChecks);
    expect(graphPlan(toProblem(d)).mutexChecks).toBe(g.mutexChecks);
  });

  it("only the GraphPlan-level heuristic spends them", () => {
    const d = packageDeliverySchemas();
    expect(liftedPlan(d, "astar-hlevel").heuristicMutexChecks).toBeGreaterThan(0);
    for (const st of ["bfs", "astar-hmax", "astar-hff", "greedy-hff"] as const) expect(liftedPlan(d, st).heuristicMutexChecks).toBe(0);
  });
});
