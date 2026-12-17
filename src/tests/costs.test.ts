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
      expect(a.actionCosts).toBeUndefined();
      expect(Object.keys(b.actionCosts!).length).toBe(2 * 2 * 6);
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

  it("lifted planning refuses costs; ground planning reports the cost in the weighted baseline", () => {
    const cfg = { domain: "road" as const, blocks: 4, balls: 3, locations: 6, trucks: 2, packages: 2, costs: true };
    expect(() => runPlanJob({ kind: "plan", cfg, mode: "lifted", strategy: "astar-hmax", cap: 500, ffRule: "first" })).toThrow(/ground-first/);
    const r = runPlanJob({ kind: "plan", cfg, mode: "ground", strategy: "astar-hmax", cap: 2000, ffRule: "first", weight: 2 });
    if (r.kind !== "plan") throw new Error();
    expect(r.run.baseline!.plan).toBe(17);
    expect(planCost(r.run.plan!)).toBeLessThanOrEqual(2 * 17);
  });
});
