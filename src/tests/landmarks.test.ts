import { describe, expect, it } from "vitest";
import { hLandmarkCount, hLandmarkHittingSet, minHittingSet, relaxedLandmarks } from "@/lib/algorithms/landmarks";
import { hPlus } from "@/lib/algorithms/relaxedHeuristics";
import { apply, plan, simulatePlan, type PlanningProblem } from "@/lib/algorithms/planning";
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

describe("minimum hitting set", () => {
  it("finds the smallest set meeting every set (hand-checked)", () => {
    expect(minHittingSet([["a", "b"], ["b", "c"], ["c", "d"]]).size).toBe(2);
    const r = minHittingSet([["a"], ["a", "b"], ["c"], ["b", "c"]]);
    expect(r.size).toBe(2);
    expect(r.actions).toEqual(["a", "c"]);
    expect(minHittingSet([]).size).toBe(0);
    expect(minHittingSet([["a"], []]).size).toBe(Infinity);
    expect(minHittingSet([["a", "b"], ["c", "d"], ["e", "f"]], 2).size).toBeNull();
  });
});

describe("landmarks of the delete relaxation", () => {
  it("the Sussman anomaly: the two goals and Clear(A), each with its achievers", () => {
    const d = sussmanSchemas();
    const info = relaxedLandmarks(toProblem(d), d.init);
    expect(info.landmarks).toEqual(["Clear(A)", "On(B,C)", "On(A,B)"]);
    expect(info.achievers["On(A,B)"]).toEqual(["FromTable(A, B)", "Move(A, C, B)"]);
    expect(info.achievers["Clear(A)"]).toContain("ToTable(C, A)");
  });

  it.each(domains)("every landmark is made true by the optimal plan, and so by a random walk that reaches the goal (%s)", (_, make) => {
    const d = make();
    const p = toProblem(d);
    const info = relaxedLandmarks(p, d.init);
    const states = simulatePlan(d.init, plan(p, "bfs").plan!);
    for (const l of info.landmarks) expect(states.some((s) => s.includes(l))).toBe(true);
    // the goals not true initially are always landmarks
    for (const g of d.goal) if (!d.init.includes(g)) expect(info.landmarks).toContain(g);
  });

  it.each(domains)("the hitting set never exceeds h⁺ or the landmark count, at sampled states (%s)", (_, make) => {
    const d = make();
    const p: PlanningProblem = toProblem(d);
    const rng = mulberry32(5);
    let s = new Set(d.init);
    for (let i = 0; i < 12; i++) {
      const hs = hLandmarkHittingSet(p, s)!;
      const hp = hPlus(p, s).h!;
      expect(hs).toBeLessThanOrEqual(hp);
      expect(hs).toBeLessThanOrEqual(hLandmarkCount(p, s));
      const acts = liftedSuccessors(d, s);
      s = apply(s, acts[Math.floor(rng() * acts.length)]);
    }
  });

  it("on a tower of 4 blocks the landmark count says 7 for a 4-move problem; the hitting set says 4", () => {
    const d = blocksDomain(4);
    const p = toProblem(d);
    expect(hLandmarkCount(p, d.init)).toBe(7);
    expect(hLandmarkHittingSet(p, d.init)).toBe(4);
  });

  it("on the road network only the goals are landmarks, so both landmark heuristics stay weak", () => {
    const d = roadDeliveryDomain(6, 2, 3);
    const info = relaxedLandmarks(toProblem(d), d.init);
    expect(info.landmarks.sort()).toEqual([...d.goal].sort());
    expect(hLandmarkHittingSet(toProblem(d), d.init)).toBe(3);
  });

  it("an unreachable goal gives ∞", () => {
    const p: PlanningProblem = { name: "x", init: ["a"], goal: ["z"], actions: [{ name: "A", pre: ["a"], add: ["b"], del: [] }] };
    expect(relaxedLandmarks(p, p.init).unreachable).toBe(true);
    expect(hLandmarkCount(p, p.init)).toBe(Infinity);
    expect(hLandmarkHittingSet(p, p.init)).toBe(Infinity);
  });
});

describe("question planning-18", () => {
  it("h_add has the largest single overestimate along the optimal plan for a tower of 4 (12 for 4)", async () => {
    const { heuristicAccuracy } = await import("@/lib/algorithms/heuristicAccuracy");
    const { hAddCosts } = await import("@/lib/algorithms/relaxedHeuristics");
    const { QUESTIONS } = await import("@/data/questions/bank");
    const d = blocksDomain(4);
    const r = heuristicAccuracy(d, { withLevel: false });
    const over = (k: "hlm" | "hadd" | "hffFirst" | "hplus") => r.summary.find((s) => s.key === k)!.maxOver;
    expect([over("hlm"), over("hadd"), over("hffFirst"), over("hplus")]).toEqual([3, 8, 1, 0]);
    expect(r.rows[0]).toMatchObject({ remaining: 4, hadd: 12, hlm: 7, hffFirst: 5, hplus: 4 });
    const c = hAddCosts(toProblem(d), d.init);
    expect([c.get("On(B,A)"), c.get("On(C,B)"), c.get("On(D,C)")]).toEqual([2, 4, 6]);
    const q = QUESTIONS.find((x) => x.id === "planning-18")!;
    expect(q.options![q.answer as number].en).toBe("h_add");
  });
});

describe("linear programming and landmark cost partitioning", () => {
  it("the simplex solver matches hand-solved LPs", async () => {
    const { maximize } = await import("@/lib/algorithms/lp");
    // max 3x + 2y, x + y ≤ 4, x + 3y ≤ 6, x ≤ 3 → x = 3, y = 1, value 11
    const r = maximize([3, 2], [[1, 1], [1, 3], [1, 0]], [4, 6, 3]);
    expect(r.status).toBe("optimal");
    expect(r.value).toBeCloseTo(11);
    expect(r.x[0]).toBeCloseTo(3);
    expect(r.x[1]).toBeCloseTo(1);
    // the fractional hitting set of a triangle: three sets {a,b}, {b,c}, {a,c} → 1.5
    const tri = maximize([1, 1, 1], [[1, 0, 1], [1, 1, 0], [0, 1, 1]], [1, 1, 1]);
    expect(tri.value).toBeCloseTo(1.5);
    expect(maximize([1], [[0]], [1]).status).toBe("unbounded");
  });

  it("uniform ≤ optimal ≤ hitting set; the tower of 4 gives 3.5 → 4 uniform and 4 optimal", async () => {
    const { uniformCostPartition, optimalCostPartition } = await import("@/lib/algorithms/landmarks");
    const d = blocksDomain(4);
    const info = relaxedLandmarks(toProblem(d), d.init);
    const u = uniformCostPartition(info);
    const o = optimalCostPartition(info);
    expect(u.value).toBeCloseTo(3.5);
    expect(u.h).toBe(4);
    expect(o.value).toBeCloseTo(4);
    expect(o.h).toBe(4);
    // the LP's shares respect every action's budget of 1
    const actions = new Set(info.landmarks.flatMap((l) => info.achievers[l]));
    for (const a of actions) expect(info.landmarks.filter((l) => info.achievers[l].includes(a)).reduce((s, l) => s + o.costs[l], 0)).toBeLessThanOrEqual(1 + 1e-9);
  });

  it.each(domains)("A* with the optimal landmark partitioning returns shortest plans (%s)", (_, make) => {
    const p = toProblem(make());
    const lm = plan(p, "astar-hlm");
    expect(lm.plan!.length).toBe(plan(p, "bfs").plan!.length);
  });

  it("is not always the better guide: on road 6/2/3 A* with landmarks expands more states than with h_max, on package delivery fewer", () => {
    const road = toProblem(roadDeliveryDomain(6, 2, 3));
    expect(plan(road, "astar-hlm").expanded).toBeGreaterThan(plan(road, "astar-hmax").expanded);
    const pkg = toProblem(packageDeliverySchemas());
    expect(plan(pkg, "astar-hlm").expanded).toBeLessThan(plan(pkg, "astar-hmax").expanded);
  });
});
