import { describe, expect, it } from "vitest";
import { blocksDomain, gripperDomain, groundReachable, roadDeliveryDomain, toProblem } from "@/lib/algorithms/schemas";
import { actionCost, applicable, apply, keyAndDoor, packageDelivery, plan, planCost, satisfiesGoal, stateKey, sussmanAnomaly, type PlanningProblem } from "@/lib/algorithms/planning";
import { buildMas, masSweep, masValue, mergeOrder } from "@/lib/algorithms/mas";
import { runPlanJob } from "@/lib/simulation/planJobs";

/** Every reachable state with its true cost-to-goal (∞ for dead ends), by exploration and backward Dijkstra. */
function exactDistances(p: PlanningProblem): Map<string, { state: string[]; h: number }> {
  const states = new Map<string, Set<string>>();
  const edges: [string, string, number][] = [];
  const queue = [new Set(p.init)];
  states.set(stateKey(p.init), queue[0]);
  while (queue.length) {
    const s = queue.pop()!;
    const k = stateKey(s);
    for (const a of p.actions)
      if (applicable(s, a)) {
        const n = apply(s, a);
        const nk = stateKey(n);
        if (!states.has(nk)) {
          states.set(nk, n);
          queue.push(n);
        }
        edges.push([k, nk, actionCost(a)]);
      }
  }
  const h = new Map<string, number>([...states].map(([k, s]) => [k, satisfiesGoal(s, p.goal) ? 0 : Infinity]));
  // Bellman-Ford style relaxation is enough at this size
  for (let changed = true; changed; ) {
    changed = false;
    for (const [a, b, c] of edges)
      if (h.get(b)! + c < h.get(a)!) {
        h.set(a, h.get(b)! + c);
        changed = true;
      }
  }
  return new Map([...states].map(([k, s]) => [k, { state: [...s], h: h.get(k)! }]));
}

const problems: [string, PlanningProblem][] = [
  ["sussman", sussmanAnomaly()],
  ["delivery", packageDelivery()],
  ["key", keyAndDoor()],
  ["blocks3", toProblem(blocksDomain(3), groundReachable(blocksDomain(3)))],
  ["gripper2", toProblem(gripperDomain(2), groundReachable(gripperDomain(2)))],
  ["road-costs", toProblem(roadDeliveryDomain(4, 1, 2, true), groundReachable(roadDeliveryDomain(4, 1, 2, true)))],
];

describe("merge-and-shrink", () => {
  it("is admissible at every bound and exact on every reachable state with no bound", () => {
    for (const [name, p] of problems) {
      const exact = exactDistances(p);
      for (const bound of [4, 16, 64, Infinity]) {
        const m = buildMas(p, bound);
        expect(m.peak, `${name} N=${bound}`).toBeLessThanOrEqual(bound === Infinity ? Infinity : bound);
        for (const { state, h } of exact.values()) {
          const v = masValue(m, state);
          if (bound === Infinity) expect(v, `${name} ${state}`).toBe(h);
          else expect(v, `${name} N=${bound}`).toBeLessThanOrEqual(h);
        }
      }
    }
  });

  it("the merge order starts with the goal facts and leaves out facts no precondition or goal mentions", () => {
    const p = packageDelivery();
    const { order, irrelevant } = mergeOrder(p);
    expect(order.slice(0, p.goal.length)).toEqual(p.goal);
    for (const f of irrelevant) {
      expect(p.goal).not.toContain(f);
      for (const a of p.actions) expect(a.pre).not.toContain(f);
    }
  });

  it("two-handed robot with 3 balls: N = 4 is lossy and weak, N = ∞ gives h* = 9 and A* expands only the plan", () => {
    const p = toProblem(gripperDomain(3), groundReachable(gripperDomain(3)));
    const r = masSweep(p, [4, 16, 64, 256, 1024, Infinity]);
    expect(r.hStar).toBe(9);
    expect(r.ucsExpanded).toBe(86);
    const [n4, n16, n64, n256, n1024, inf] = r.rows;
    // quoted in question planning-22: the bound does not help between 64 and 256
    expect(n64.hInit).toBe(4);
    expect(n256.hInit).toBe(4);
    expect(n4.lossy).toBe(true);
    expect(n4.hInit).toBe(1);
    expect(n16.lossy).toBe(false);
    expect(n1024.hInit).toBe(5);
    expect(n1024.expanded).toBe(64);
    expect(inf.hInit).toBe(9);
    expect(inf.expanded).toBe(9);
    expect(inf.peak).toBe(2032);
    for (const row of r.rows) expect(row.cost).toBe(9);
  });

  it("A* with merge-and-shrink finds cheapest plans, also with road costs", () => {
    for (const [, p] of problems) {
      const u = plan(p, "ucs", 50000);
      const m = plan(p, "astar-mas", 50000);
      expect(planCost(m.plan!)).toBe(planCost(u.plan!));
      expect(m.expanded).toBeLessThanOrEqual(u.expanded);
    }
  });

  it("an unreachable goal makes the initial state a recognised dead end", () => {
    const p: PlanningProblem = { name: "stuck", init: ["A"], goal: ["B"], actions: [{ name: "noop", pre: ["A"], add: ["A"], del: [] }] };
    expect(buildMas(p, 16).hInit).toBe(Infinity);
    expect(plan(p, "astar-mas", 100).plan).toBeNull();
  });

  it("a product past the hard limit is refused instead of exhausting memory", { timeout: 30000 }, () => {
    const d = roadDeliveryDomain(6, 2, 3, true);
    expect(() => buildMas(toProblem(d, groundReachable(d)), Infinity)).toThrow(/smaller bound/);
    const r = masSweep(toProblem(d, groundReachable(d)), [16, Infinity], 200);
    expect(r.rows[1].error).toMatch(/smaller bound/);
    expect(r.rows[0].error).toBeUndefined();
  });

  it("runs as a worker job", () => {
    const r = runPlanJob({ kind: "mas", source: { preset: "delivery" }, bounds: [16, Infinity] });
    expect(r.kind).toBe("mas");
    if (r.kind !== "mas") return;
    expect(r.result.hStar).toBe(6);
    expect(r.result.rows[1].hInit).toBe(6);
  });
});
