import { describe, expect, it } from "vitest";
import { blocksDomain, gripperDomain, groundReachable, liftedHmax, liftedLayerMatcher, liftedMutexLevel, liftedPlan, liftedSuccessors, packageDeliverySchemas, roadDeliveryDomain, toProblem, type Domain } from "@/lib/algorithms/schemas";
import { firstDifference, groundGraphPlan, liftedGraphPlan } from "@/lib/algorithms/liftedGraphplan";
import { sussmanSchemas } from "@/lib/algorithms/liftedPop";
import { apply, plan, type StripsAction } from "@/lib/algorithms/planning";
import { mutexLevel } from "@/lib/algorithms/graphplan";
import { mulberry32 } from "@/lib/random/rng";

const domains: [string, () => Domain][] = [
  ["Sussman", sussmanSchemas],
  ["blocks 4", () => blocksDomain(4)],
  ["gripper 3", () => gripperDomain(3)],
  ["road 4/2/2", () => roadDeliveryDomain(4, 2, 2)],
  ["package delivery", packageDeliverySchemas],
];

/** A schema without preconditions, and one whose precondition uses the same predicate twice. */
const edgeCases = (): Domain => ({
  name: "edge cases",
  objects: { node: ["a", "b", "c", "d"] },
  init: ["Edge(a,b)", "Edge(b,c)", "Edge(c,d)"],
  goal: ["Path(a,d)"],
  schemas: [
    { name: "Ping", params: [], pre: [], add: ["Pinged"], del: [] },
    { name: "Start", params: [{ name: "?x", type: "node" }, { name: "?y", type: "node" }], pre: ["Edge(?x,?y)"], add: ["Path(?x,?y)"], del: [] },
    { name: "Join", params: [{ name: "?x", type: "node" }, { name: "?y", type: "node" }, { name: "?z", type: "node" }], pre: ["Path(?x,?y)", "Path(?y,?z)"], add: ["Path(?x,?z)"], del: [], distinct: true },
  ],
});

/** States met on random walks from the initial state, using real (not relaxed) transitions. */
function walkStates(d: Domain, steps = 12, walks = 4): Set<string>[] {
  const rng = mulberry32(7);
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

const names = (as: StripsAction[]) => as.map((a) => a.name).sort();

describe("semi-naive (new facts only) matching", () => {
  it.each([...domains, ["edge cases", edgeCases] as [string, () => Domain]])("grounds exactly the same actions, layers and facts, with no more unifications (%s)", (_, make) => {
    const d = make();
    const a = groundReachable(d, "naive");
    const b = groundReachable(d, "semi-naive");
    expect(names(b.actions)).toEqual(names(a.actions));
    expect(b.actionLayer).toEqual(a.actionLayer);
    expect(b.factLayer).toEqual(a.factLayer);
    expect(b.layers).toBe(a.layers);
    expect(b.matchAttempts).toBeLessThanOrEqual(a.matchAttempts);
  });

  it("finds a substitution once even when two preconditions share a predicate", () => {
    const g = groundReachable(edgeCases(), "semi-naive");
    expect(g.actions.filter((x) => x.name.startsWith("Ping"))).toHaveLength(1);
    expect(g.factLayer["Path(a,d)"]).toBe(3);
    const seen = new Set(g.actions.map((x) => x.name));
    expect(seen.size).toBe(g.actions.length);
  });

  it.each(domains)("gives the same lifted h_max as re-matching everything, on states along random walks (%s)", (_, make) => {
    const d = make();
    for (const s of walkStates(d)) {
      const semi = { n: 0 };
      const naive = { n: 0 };
      expect(liftedHmax(d, s, semi, undefined, undefined, "semi-naive")).toBe(liftedHmax(d, s, naive, undefined, undefined, "naive"));
      expect(semi.n).toBeLessThanOrEqual(naive.n);
    }
  });

  it("a layer matcher returns what full matching returns, as the fact set grows", () => {
    const d = roadDeliveryDomain(4, 2, 2);
    const g = groundReachable(d);
    const layers = Math.max(...Object.values(g.factLayer));
    const match = liftedLayerMatcher(d, "semi-naive");
    for (let k = 0; k <= layers; k++) {
      const facts = g.facts.filter((f) => g.factLayer[f] <= k);
      expect(names(match(facts))).toEqual(names(liftedSuccessors(d, facts)));
    }
  });

  it.each(domains)("builds the same lifted planning graph both ways, and saves work (%s)", (_, make) => {
    const d = make();
    const semi = liftedGraphPlan(d, 20, "semi-naive");
    const naive = liftedGraphPlan(d, 20, "naive");
    expect(firstDifference(semi.levels, naive.levels)).toBeNull();
    expect(semi.plan?.length).toBe(naive.plan?.length);
    expect(semi.work).toBeLessThan(naive.work);
    semi.layerWork.forEach((w, k) => expect(w).toBeLessThanOrEqual(naive.layerWork[k]));
  });

  it("spends nothing on a layer that adds no facts", () => {
    const r = liftedGraphPlan(gripperDomain(4));
    const zero = r.layerWork.map((w, k) => (w === 0 ? k : -1)).filter((k) => k >= 0);
    expect(zero.length).toBeGreaterThan(0);
    for (const k of zero) expect(r.levels[k].facts).toEqual(r.levels[k - 1]?.facts ?? r.levels[k].facts);
  });

  it("semi-naive grounding inside ground GraphPlan leaves the graph unchanged", () => {
    const d = roadDeliveryDomain(4, 2, 2);
    expect(firstDifference(groundGraphPlan(d, 20, "semi-naive").levels, groundGraphPlan(d, 20, "naive").levels)).toBeNull();
  });
});

describe("lifted GraphPlan level as an A* heuristic", () => {
  it.each(domains)("equals the ground mutex level on states along random walks (%s)", (_, make) => {
    const d = make();
    const problem = toProblem(d);
    for (const s of walkStates(d, 8, 3)) expect(liftedMutexLevel(d, s)).toBe(mutexLevel(problem, s));
  });

  it.each(domains)("lifted A* with it returns plans as short as BFS and never expands more than with h_max (%s)", (_, make) => {
    const d = make();
    const bfs = plan(toProblem(d), "bfs");
    const level = liftedPlan(d, "astar-hlevel");
    const hmax = liftedPlan(d, "astar-hmax");
    expect(level.plan!.length).toBe(bfs.plan!.length);
    expect(level.heuristicMatches).toBeGreaterThan(0);
    expect(level.expanded).toBeLessThanOrEqual(hmax.expanded);
  });

  it("is never below lifted h_max", () => {
    for (const [, make] of domains) {
      const d = make();
      for (const s of walkStates(d, 8, 2)) expect(liftedMutexLevel(d, s)).toBeGreaterThanOrEqual(liftedHmax(d, s));
    }
  });
});
