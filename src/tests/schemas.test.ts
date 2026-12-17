import { describe, expect, it } from "vitest";
import {
  blocksDomain,
  gripperDomain,
  groundNaive,
  groundReachable,
  liftedHmax,
  liftedPlan,
  liftedSuccessors,
  naiveCount,
  packageDeliverySchemas,
  parseAtom,
  roadDeliveryDomain,
  staticPredicates,
  substitute,
  toProblem,
  untypedCount,
} from "@/lib/algorithms/schemas";
import { apply, applicable, hMax, packageDelivery, plan, simulatePlan, stateKey, type StripsAction } from "@/lib/algorithms/planning";
import { MinHeap } from "@/lib/algorithms/heap";

const sig = (a: StripsAction) => [a.pre, a.add, a.del].map((l) => [...l].sort().join("&")).join(" / ");

/** Every ground action applicable in some state reachable from init (exhaustive BFS over real states). */
function reallyApplicable(init: string[], actions: StripsAction[]): Set<string> {
  const used = new Set<string>();
  const start = new Set(init);
  const seen = new Set([stateKey(start)]);
  const queue = [start];
  while (queue.length) {
    const s = queue.shift()!;
    for (const a of actions) {
      if (!applicable(s, a)) continue;
      used.add(a.name);
      const n = apply(s, a);
      const k = stateKey(n);
      if (!seen.has(k)) {
        seen.add(k);
        queue.push(n);
      }
    }
  }
  return used;
}

describe("action schemas", () => {
  it("parses atoms and substitutes parameters", () => {
    expect(parseAtom("On(?b, ?x)")).toEqual({ pred: "On", args: ["?b", "?x"] });
    expect(parseAtom("HandEmpty")).toEqual({ pred: "HandEmpty", args: [] });
    expect(substitute("On(?b,?x)", { "?b": "A", "?x": "Table" })).toBe("On(A,Table)");
    expect(substitute("Road(L1,?y)", { "?y": "L2" })).toBe("Road(L1,L2)");
  });

  it("grounding the Package Delivery schemas reproduces the hand-written ground actions and the same 6-step plan", () => {
    const d = packageDeliverySchemas();
    const g = groundReachable(d);
    const hand = packageDelivery();
    expect(new Set(g.actions.map(sig))).toEqual(new Set(hand.actions.map(sig)));
    const res = plan(toProblem(d, g), "bfs");
    expect(res.plan).toHaveLength(6);
    expect(simulatePlan(d.init, res.plan!).at(-1)).toEqual(expect.arrayContaining(d.goal));
  });

  it("reachability grounding never drops an action that a really reachable state can apply", () => {
    for (const d of [gripperDomain(2), roadDeliveryDomain(4, 1, 2), blocksDomain(3)]) {
      const reach = new Set(groundReachable(d).actions.map((a) => a.name));
      for (const name of reallyApplicable(d.init, groundNaive(d))) expect(reach.has(name), `${d.name}: ${name}`).toBe(true);
    }
  });

  it("static Road facts prune Drive to adjacent locations, while types alone keep every pair", () => {
    const n = 8,
      trucks = 2;
    const d = roadDeliveryDomain(n, trucks, 3);
    expect(staticPredicates(d)).toEqual(["Road"]);
    const drive = groundReachable(d).perSchema.find((s) => s.schema === "Drive")!;
    expect(drive.naive).toBe(trucks * n * (n - 1));
    expect(drive.reachable).toBe(trucks * 2 * n);
    expect(drive.untyped).toBeGreaterThan(drive.naive);
  });

  it("counts substitutions with and without types", () => {
    const d = gripperDomain(4);
    const pick = d.schemas.find((s) => s.name === "Pick")!;
    expect(naiveCount(d, pick)).toBe(4 * 2 * 2);
    expect(untypedCount(d, pick)).toBe(8 ** 3);
    const move = d.schemas.find((s) => s.name === "Move")!;
    expect(naiveCount(d, move)).toBe(2); // distinct rooms
  });

  it("records the relaxed layer at which facts first appear", () => {
    const d = blocksDomain(4);
    const g = groundReachable(d);
    for (const f of d.init) expect(g.factLayer[f]).toBe(0);
    expect(g.factLayer["OnTable(A)"]).toBe(1);
    expect(g.factLayer["Clear(B)"]).toBe(1);
    expect(g.factLayer["On(B,A)"]).toBe(2);
  });

  it("plans over the grounded actions: reversing a 4-tower takes 4 moves and two hands carry 4 balls in 11 actions", () => {
    expect(plan(toProblem(blocksDomain(4)), "bfs").plan).toHaveLength(4);
    expect(plan(toProblem(gripperDomain(4)), "bfs").plan).toHaveLength(11);
    expect(plan(toProblem(gripperDomain(4)), "astar-hmax").plan).toHaveLength(11);
  });
});

describe("MinHeap", () => {
  it("pops in comparator order with stable tie-breaking by a secondary key", () => {
    const h = new MinHeap<[number, number]>((a, b) => a[0] - b[0] || a[1] - b[1]);
    const xs: [number, number][] = [[3, 0], [1, 1], [2, 2], [1, 3], [0, 4], [2, 5]];
    for (const x of xs) h.push(x);
    const out: [number, number][] = [];
    while (h.size) out.push(h.pop()!);
    expect(out).toEqual([[0, 4], [1, 1], [1, 3], [2, 2], [2, 5], [3, 0]]);
    expect(h.pop()).toBeUndefined();
  });
});

describe("grounding question check", () => {
  it("planning-11: 3 trucks on a ring of 6 keep 36 Drive actions", () => {
    const drive = groundReachable(roadDeliveryDomain(6, 3, 1)).perSchema.find((s) => s.schema === "Drive")!;
    expect(drive.naive).toBe(90);
    expect(drive.reachable).toBe(36);
  });
});

describe("lifted planning", () => {
  it("lifted successors are exactly the reachable ground actions applicable in each state reached", () => {
    for (const d of [gripperDomain(2), roadDeliveryDomain(4, 1, 2), blocksDomain(3)]) {
      const ground = groundReachable(d).actions;
      const start = new Set(d.init);
      const seen = new Set([stateKey(start)]);
      const queue = [start];
      while (queue.length) {
        const s = queue.shift()!;
        const lifted = liftedSuccessors(d, s).map((a) => a.name).sort();
        const grounded = ground.filter((a) => applicable(s, a)).map((a) => a.name).sort();
        expect(lifted).toEqual(grounded);
        for (const a of ground.filter((x) => applicable(s, x))) {
          const n = apply(s, a);
          if (!seen.has(stateKey(n))) {
            seen.add(stateKey(n));
            queue.push(n);
          }
        }
      }
    }
  });

  it("lifted h_max equals h_max over the reachable ground actions", () => {
    for (const d of [blocksDomain(4), gripperDomain(3), roadDeliveryDomain(6, 2, 2)]) {
      const p = toProblem(d);
      // the initial state and every state along a BFS plan
      const states = simulatePlan(d.init, plan(p, "bfs").plan!);
      for (const s of states) expect(liftedHmax(d, s)).toBe(hMax(p, s));
    }
    expect(liftedHmax(packageDeliverySchemas(), ["Truck(Depot)"])).toBe(Infinity);
  });

  it("lifted BFS and A* return plans as short as the grounded planners, without building every ground action", () => {
    for (const d of [blocksDomain(4), gripperDomain(4), packageDeliverySchemas()]) {
      const g = groundReachable(d);
      const best = plan(toProblem(d, g), "bfs").plan!.length;
      const bfs = liftedPlan(d, "bfs");
      const astar = liftedPlan(d, "astar-hmax");
      expect(bfs.plan).toHaveLength(best);
      expect(astar.plan).toHaveLength(best);
      expect(simulatePlan(d.init, astar.plan!).at(-1)).toEqual(expect.arrayContaining(d.goal));
      expect(bfs.instantiated).toBeLessThanOrEqual(g.actions.length);
      expect(bfs.successorMatches).toBeGreaterThan(0);
    }
    // greedy on Blocks World touches only a fraction of the ground actions
    const greedy = liftedPlan(blocksDomain(6), "greedy");
    expect(greedy.plan).toHaveLength(6);
    expect(greedy.instantiated).toBeLessThan(groundReachable(blocksDomain(6)).actions.length / 4);
  });

  it("lifted search reports unsolvable problems", () => {
    const d = { ...packageDeliverySchemas(), init: ["Pkg(P1,Depot)", "Pkg(P2,A)"] }; // no truck anywhere
    const r = liftedPlan(d, "bfs");
    expect(r.plan).toBeNull();
    expect(r.truncated).toBe(false);
  });
});
