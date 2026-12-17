import { describe, expect, it } from "vitest";
import { hAdd, hFF, hMax, hMaxCosts, plan, planCost, relaxedPlanningGraph, simulatePlan, satisfiesGoal, type PlanningProblem } from "@/lib/algorithms/planning";
import { blocksDomain, groundReachable, roadDeliveryDomain, toProblem } from "@/lib/algorithms/schemas";
import { randomRoad } from "@/lib/algorithms/instances";
import { lmCut } from "@/lib/algorithms/lmcut";
import { hLandmarkOCP, optimalCostPartition, relaxedLandmarks, uniformCostPartition } from "@/lib/algorithms/landmarks";
import { runLeague } from "@/lib/algorithms/league";
import { runPlanJob } from "@/lib/simulation/planJobs";

const prob = (d: ReturnType<typeof roadDeliveryDomain>) => toProblem(d, groundReachable(d));
const OPTIMAL = ["ucs", "astar-hmax", "astar-hlm", "astar-lmcut"] as const;

describe("action costs", () => {
  it("road lengths: Drive costs the length, the same both ways; Load and Unload cost 1", () => {
    const p = prob(roadDeliveryDomain(6, 2, 2, true));
    const drive = p.actions.filter((a) => a.name.startsWith("Drive("));
    expect(drive.length).toBeGreaterThan(0);
    for (const a of drive) {
      expect(a.cost).toBeGreaterThanOrEqual(1);
      expect(a.cost).toBeLessThanOrEqual(5);
      const m = a.name.match(/^Drive\((\w+), (\w+), (\w+)\)$/)!;
      expect(p.actions.find((b) => b.name === `Drive(${m[1]}, ${m[3]}, ${m[2]})`)!.cost).toBe(a.cost);
    }
    expect(p.actions.filter((a) => !a.name.startsWith("Drive(")).every((a) => a.cost === undefined)).toBe(true);
    expect(new Set(drive.map((a) => a.cost)).size).toBeGreaterThan(1);
  });

  it("random instances are the same with and without costs, apart from the costs", () => {
    for (const seed of [1, 2, 3]) {
      const a = randomRoad(6, 2, 2, seed);
      const b = randomRoad(6, 2, 2, seed, true);
      expect(b.init).toEqual(a.init);
      expect(b.goal).toEqual(a.goal);
      expect(a.functions).toBeUndefined();
      expect(Object.keys(b.functions!.length).length).toBe(2 * 6);
      expect(b.schemas.find((s) => s.name === "Drive")!.cost).toEqual({ fn: "length", args: ["?x", "?y"] });
    }
  });

  it("with unit costs, cost-based h_max equals the layered h_max", () => {
    const d = blocksDomain(4);
    const p = toProblem(d, groundReachable(d));
    const cost = hMaxCosts(p, p.init);
    expect(Math.max(...p.goal.map((g) => cost.get(g)!))).toBe(relaxedPlanningGraph(p, p.init).hMax);
  });

  it("every cost-optimal planner returns the same cost, never above BFS's plan cost; heuristics stay below it", () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const p = prob(randomRoad(6, 2, 2, seed, true));
      const ucs = plan(p, "ucs", 5000);
      const c = planCost(ucs.plan!);
      for (const s of OPTIMAL) {
        const r = plan(p, s, 5000);
        expect(planCost(r.plan!)).toBe(c);
        expect(satisfiesGoal(new Set(simulatePlan(p.init, r.plan!).at(-1)!), p.goal)).toBe(true);
      }
      expect(planCost(plan(p, "bfs", 5000).plan!)).toBeGreaterThanOrEqual(c);
      expect(hMax(p, p.init)).toBeLessThanOrEqual(c);
      expect(lmCut(p, p.init).h).toBeLessThanOrEqual(c);
      expect(lmCut(p, p.init).h).toBeGreaterThanOrEqual(hMax(p, p.init));
      expect(hLandmarkOCP(p, p.init)).toBeLessThanOrEqual(c);
    }
  });

  it("BFS's fewest-actions plan can cost more: seed 4 costs 30 by BFS, 21 at best", () => {
    const p = prob(randomRoad(6, 2, 2, 4, true));
    const bfs = plan(p, "bfs", 5000).plan!;
    const ucs = plan(p, "ucs", 5000).plan!;
    expect([planCost(bfs), bfs.length]).toEqual([30, 10]);
    expect([planCost(ucs), ucs.length]).toEqual([21, 10]);
  });

  it("h_add and h_FF add up costs", () => {
    const p: PlanningProblem = {
      name: "two roads",
      init: ["At(A)"],
      goal: ["At(C)"],
      actions: [
        { name: "Short", pre: ["At(A)"], add: ["At(B)"], del: ["At(A)"], cost: 4 },
        { name: "Long", pre: ["At(B)"], add: ["At(C)"], del: ["At(B)"], cost: 3 },
        { name: "Direct", pre: ["At(A)"], add: ["At(C)"], del: ["At(A)"], cost: 9 },
      ],
    };
    expect(hMax(p, p.init)).toBe(7);
    expect(hAdd(p, p.init)).toBe(7);
    expect(lmCut(p, p.init).h).toBe(7);
    expect(planCost(plan(p, "bfs").plan!)).toBe(9);
    expect(planCost(plan(p, "ucs").plan!)).toBe(7);
    expect(hFF(p, p.init)).toBe(9); // h_FF extracts the first-layer achiever of At(C), Direct, and overestimates
  });

  it("cost partitioning splits each action's cost", () => {
    const p = prob(randomRoad(5, 1, 1, 2, true));
    const info = relaxedLandmarks(p, p.init);
    expect(info.cost).toBeDefined();
    const u = uniformCostPartition(info);
    const o = optimalCostPartition(info);
    expect(u.value).toBeLessThanOrEqual(o.value + 1e-9);
    expect(o.h).toBeLessThanOrEqual(planCost(plan(p, "ucs").plan!));
  });

  it("the league scores cost: BFS is not counted as optimal, UCS always is", () => {
    const r = runLeague({ domain: "road", blocks: 4, balls: 3, locations: 6, trucks: 2, packages: 2, costs: true }, ["bfs", "ucs", "astar-lmcut"], [1, 2, 3, 4, 5, 6], 5000);
    const s = Object.fromEntries(r.summary.map((x) => [x.guide, x]));
    expect(s.bfs.admissible).toBe(false);
    expect(s.ucs.optimalCount).toBe(6);
    expect(s["astar-lmcut"].optimalCount).toBe(6);
    expect(s.bfs.optimalCount).toBe(4);
  });

  it("lifted planning reads costs from the schema; the weighted baseline reports the cost", () => {
    const cfg = { domain: "road" as const, blocks: 4, balls: 3, locations: 6, trucks: 2, packages: 2, costs: true };
    for (const strategy of ["astar-hmax", "astar-lmcut", "astar-hlm"] as const) {
      const l = runPlanJob({ kind: "plan", cfg, mode: "lifted", strategy, cap: 1000, ffRule: "first" });
      if (l.kind !== "plan") throw new Error();
      expect(planCost(l.run.plan!)).toBe(17);
    }
    const r = runPlanJob({ kind: "plan", cfg, mode: "ground", strategy: "astar-hmax", cap: 2000, ffRule: "first", weight: 2 });
    if (r.kind !== "plan") throw new Error();
    expect(r.run.baseline!.plan).toBe(17);
    expect(planCost(r.run.plan!)).toBeLessThanOrEqual(2 * 17);
  });
});

import { heuristicAccuracy, sampledAccuracy } from "@/lib/algorithms/heuristicAccuracy";

describe("accuracy with action costs", () => {
  const d = roadDeliveryDomain(6, 2, 2, true);
  it("h* is the cheapest remaining cost; the cost-aware admissible heuristics never overestimate", () => {
    const r = heuristicAccuracy(d, {});
    expect(r.costs).toBe(true);
    expect(r.rows[0].remaining).toBe(17);
    expect(r.rows.at(-1)!.remaining).toBe(0);
    expect(r.summary.map((s) => s.key)).toEqual(["hmax", "hlmucp", "hlmocp", "hlmcut", "hpdb", "hplus", "hadd", "hffFirst", "hffFF"]);
    for (const k of ["hmax", "hlmucp", "hlmocp", "hlmcut", "hpdb", "hplus"] as const) expect(r.summary.find((s) => s.key === k)!.overestimates).toBe(0);
    for (const row of r.rows) {
      expect(row.hlevel).toBeNull();
      // h_max ≤ LM-cut ≤ h⁺ ≤ h_FF and h⁺ ≤ h_add, with costs too
      expect(row.hlmcut!).toBeGreaterThanOrEqual(row.hmax);
      expect(row.hplus!).toBeGreaterThanOrEqual(row.hlmcut!);
      expect(row.hplus!).toBeLessThanOrEqual(row.hffFirst);
      expect(row.hplus!).toBeLessThanOrEqual(row.hadd);
    }
    // costs decrease along the plan by each action's cost
    for (let i = 1; i < r.rows.length; i++) expect(r.rows[i - 1].remaining - r.rows[i].remaining).toBe(r.plan![i - 1].cost ?? 1);
  });

  it("sampled states are solved for cost too", () => {
    const r = sampledAccuracy(d, { samples: 12, walkLength: 8, seed: 2 });
    expect(r.costs).toBe(true);
    for (const k of ["hmax", "hlmocp", "hlmcut", "hpdb"] as const) expect(r.summary.find((s) => s.key === k)!.overestimates).toBe(0);
    for (const row of r.rows) {
      const p = { ...prob(d), init: row.state };
      if (Number.isFinite(row.remaining)) expect(row.remaining).toBe(planCost(plan(p, "ucs", 20000).plan!));
    }
  });
});

import { instantiate, liftedPlan, liftedSuccessors } from "@/lib/algorithms/schemas";

describe("costs on schemas", () => {
  it("instantiate reads a static function of the parameters, and refuses a missing value", () => {
    const d = roadDeliveryDomain(4, 1, 1, true);
    const drive = d.schemas.find((s) => s.name === "Drive")!;
    const a = instantiate(drive, { "?t": "T1", "?x": "L1", "?y": "L2" }, d.functions);
    expect(a.cost).toBe(d.functions!.length["L1,L2"]);
    expect(() => instantiate(drive, { "?t": "T1", "?x": "L1", "?y": "L3" }, d.functions)).toThrow(/No value for length\(L1,L3\)/);
    const load = instantiate(d.schemas.find((s) => s.name === "Load")!, { "?p": "P1", "?t": "T1", "?l": "L1" }, d.functions);
    expect(load.cost).toBeUndefined();
  });

  it("lifted successors carry the same costs as the ground actions", () => {
    const d = randomRoad(6, 2, 2, 3, true);
    const ground = new Map(prob(d).actions.map((a) => [a.name, a.cost]));
    for (const a of liftedSuccessors(d, d.init)) expect(a.cost).toBe(ground.get(a.name));
  });

  it("lifted A* finds plans as cheap as ground A* on random instances with costs", () => {
    for (const seed of [1, 4, 6]) {
      const d = randomRoad(6, 2, 2, seed, true);
      const g = planCost(plan(prob(d), "ucs", 20000).plan!);
      for (const s of ["astar-hmax", "astar-lmcut"] as const) expect(planCost(liftedPlan(d, s, 3000).plan!)).toBe(g);
    }
  });
});

import { explainState } from "@/lib/algorithms/explainHeuristics";
import { hPlus } from "@/lib/algorithms/relaxedHeuristics";

describe("explain and h⁺ with costs", () => {
  it("h⁺ is the cheapest relaxed plan: never above h* and never below h_max, and its plan costs h⁺", () => {
    const d = roadDeliveryDomain(6, 2, 2, true);
    const p = prob(d);
    const r = hPlus(p, p.init, 20000);
    expect(r.h).toBe(planCost(r.plan));
    expect(r.h!).toBeGreaterThanOrEqual(hMax(p, p.init));
    expect(r.h!).toBeLessThanOrEqual(17);
  });

  it("every number in the explanation matches its accuracy row", () => {
    const d = roadDeliveryDomain(6, 2, 2, true);
    const rep = heuristicAccuracy(d, {});
    for (const row of rep.rows) {
      const ex = explainState(d, row.state);
      expect(ex.costs).toBe(true);
      expect(ex.hmax).toBe(row.hmax);
      expect(Math.max(0, ...ex.goals.map((g) => g.layer ?? 0))).toBe(row.hmax);
      expect(ex.hadd).toBe(row.hadd);
      expect(ex.hffFirst).toBe(row.hffFirst);
      expect(ex.hffFF).toBe(row.hffFF);
      expect(ex.relaxedFirst.reduce((a, x) => a + x.cost, 0)).toBe(row.hffFirst);
      expect(ex.hplus).toBe(row.hplus);
      expect(ex.lmcutValue).toBe(row.hlmcut);
      expect(Math.max(0, Math.ceil(ex.optimalValue - 1e-6))).toBe(row.hlmocp);
      expect(ex.pdbValue).toBe(row.hpdb);
    }
  });
});
