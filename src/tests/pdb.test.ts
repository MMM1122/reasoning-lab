import { describe, expect, it } from "vitest";
import { blocksDomain, gripperDomain, groundReachable, roadDeliveryDomain, toProblem, type Domain } from "@/lib/algorithms/schemas";
import { actionCost, apply, applicable, hMax, plan, planCost } from "@/lib/algorithms/planning";
import { buildPattern, goalPatterns, hPDB, patternDatabase, patternValue } from "@/lib/algorithms/pdb";
import { heuristicAccuracy, sampledAccuracy } from "@/lib/algorithms/heuristicAccuracy";
import { mulberry32 } from "@/lib/random/rng";

const prob = (d: Domain) => toProblem(d, groundReachable(d));

describe("pattern databases", () => {
  it("one pattern per goal, holding the facts that mention its objects", () => {
    const p = prob(blocksDomain(4));
    const pats = goalPatterns(p);
    expect(pats.map((x) => x.goal)).toEqual(p.goal);
    const first = pats[0];
    const objs = first.goal.slice(first.goal.indexOf("(") + 1, -1).split(",");
    expect(first.facts.every((f) => objs.some((o) => f.includes(o)))).toBe(true);
    expect(first.facts).toContain(first.goal);
  });

  it("never overestimate: along optimal plans and on sampled states", () => {
    for (const d of [blocksDomain(4), gripperDomain(3), roadDeliveryDomain(5, 2, 2)]) {
      const r = heuristicAccuracy(d, { withLevel: false, withHPlus: false, withLandmarks: false });
      expect(r.summary.find((s) => s.key === "hpdb")!.overestimates).toBe(0);
      const sr = sampledAccuracy(d, { withLevel: false, withHPlus: false, withLandmarks: false, samples: 15, walkLength: 8, seed: 3 });
      expect(sr.summary.find((s) => s.key === "hpdb")!.overestimates).toBe(0);
    }
  });

  it("are consistent: h drops by at most the action's cost along any transition", () => {
    for (const d of [blocksDomain(5), gripperDomain(3), roadDeliveryDomain(6, 2, 2, true)]) {
      const p = prob(d);
      const rng = mulberry32(5);
      let s = new Set(p.init);
      for (let i = 0; i < 30; i++) {
        const acts = p.actions.filter((a) => applicable(s, a));
        for (const a of acts) expect(hPDB(p, s)).toBeLessThanOrEqual(actionCost(a) + hPDB(p, apply(s, a)));
        s = apply(s, acts[Math.floor(rng() * acts.length)]);
      }
    }
  });

  it("A* with them returns cheapest plans, with unit costs and with road lengths", () => {
    for (const d of [blocksDomain(4), blocksDomain(5), gripperDomain(3), roadDeliveryDomain(6, 2, 2), roadDeliveryDomain(6, 2, 2, true)]) {
      const p = prob(d);
      expect(planCost(plan(p, "astar-pdb", 5000).plan!)).toBe(planCost(plan(p, "ucs", 20000).plan!));
    }
  });

  it("an abstraction can beat the relaxation, and lose to it", () => {
    // two-handed robot: h_max sees one Move + Drop; each ball's pattern keeps the robot's room and the grippers
    const g = prob(gripperDomain(3));
    expect([hMax(g, g.init), hPDB(g, g.init)]).toEqual([2, 5]);
    expect(plan(g, "astar-pdb", 5000).expanded).toBeLessThan(plan(g, "astar-hmax", 5000).expanded);
    // road: a package's pattern drops where the trucks are, except at its own places, so trucks seem to teleport
    const r = prob(roadDeliveryDomain(6, 2, 3));
    expect([hMax(r, r.init), hPDB(r, r.init)]).toEqual([4, 3]);
    expect(plan(r, "astar-pdb", 5000).expanded).toBeGreaterThan(plan(r, "astar-hmax", 5000).expanded);
  });

  it("drop a pattern whose abstract space is too large (it then contributes 0), and cache per problem", () => {
    const p = prob(blocksDomain(5));
    const big = buildPattern(p, p.goal[0], goalPatterns(p)[0].facts, 10);
    expect(big.dropped).toBe(true);
    expect(patternValue(big, p.init)).toBe(0);
    expect(patternDatabase(p)).toBe(patternDatabase(p));
  });
});

describe("numbers quoted in question planning-20", () => {
  it("gripper 3: each ball's pattern holds all three goal facts; road 6/2/3: a package's pattern only sees trucks at its goal", () => {
    const g = prob(gripperDomain(3));
    const db = patternDatabase(g);
    expect(db.patterns.map((p) => p.hInit)).toEqual([5, 5, 5]);
    for (const p of db.patterns) for (const goal of g.goal) expect(p.facts).toContain(goal);
    expect(planCost(plan(g, "astar-pdb", 5000).plan!)).toBe(9);
    const r = prob(roadDeliveryDomain(6, 2, 3));
    const rdb = patternDatabase(r);
    expect(Math.max(...rdb.patterns.map((p) => p.hInit))).toBe(3);
    const goalPlace = r.goal[0].slice(r.goal[0].indexOf(",") + 1, -1);
    expect(rdb.patterns[0].facts.filter((f) => f.startsWith("TruckAt(")).every((f) => f.endsWith(`,${goalPlace})`))).toBe(true);
    expect(planCost(plan(r, "astar-pdb", 5000).plan!)).toBe(11);
  });
});
