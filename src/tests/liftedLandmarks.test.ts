import { describe, expect, it } from "vitest";
import { blocksDomain, gripperDomain, groundReachable, liftedPlan, liftedSuccessors, localRelaxedProblem, roadDeliveryDomain, toProblem } from "@/lib/algorithms/schemas";
import { apply, plan } from "@/lib/algorithms/planning";
import { hLandmarkOCP, relaxedLandmarks } from "@/lib/algorithms/landmarks";
import { hLmCut } from "@/lib/algorithms/lmcut";
import { mulberry32 } from "@/lib/random/rng";
import { runPlanJob } from "@/lib/simulation/planJobs";

const domains = [blocksDomain(4), gripperDomain(3), roadDeliveryDomain(5, 2, 2)];

describe("lifted landmarks (local relaxed actions instantiated per state)", () => {
  it("give the same landmarks, cost partitioning and LM-cut as the ground problem on random-walk states", () => {
    for (const d of domains) {
      const ground = toProblem(d, groundReachable(d));
      const rng = mulberry32(11);
      let s = new Set(d.init);
      for (let step = 0; step < 8; step++) {
        const local = localRelaxedProblem(d, s);
        const gi = relaxedLandmarks(ground, s);
        const li = relaxedLandmarks(local, s);
        expect(li.landmarks).toEqual(gi.landmarks);
        expect(li.achievers).toEqual(gi.achievers);
        expect(hLandmarkOCP(local, s)).toBe(hLandmarkOCP(ground, s));
        expect(hLmCut(local, s)).toBe(hLmCut(ground, s));
        const succ = liftedSuccessors(d, s);
        s = apply(s, succ[Math.floor(rng() * succ.length)]);
      }
    }
  });

  it("local actions are a subset of the ground actions, and count their unifications", () => {
    const d = roadDeliveryDomain(6, 2, 2);
    const names = new Set(groundReachable(d).actions.map((a) => a.name));
    const counter = { n: 0 };
    const local = localRelaxedProblem(d, d.init, counter);
    expect(local.actions.every((a) => names.has(a.name))).toBe(true);
    expect(counter.n).toBeGreaterThan(0);
  });

  it("lifted A* with landmarks or LM-cut matches ground-first: same plan length and expansions", () => {
    for (const d of [...domains, blocksDomain(5)]) {
      const ground = toProblem(d, groundReachable(d));
      for (const st of ["astar-hlm", "astar-lmcut"] as const) {
        const l = liftedPlan(d, st, 3000);
        const g = plan(ground, st, 3000);
        expect(l.plan?.length).toBe(g.plan?.length);
        expect(l.expanded).toBe(g.expanded);
        expect(l.heuristicMatches).toBeGreaterThan(0);
      }
    }
  });

  it("the worker runs lifted landmark planning; uniform-cost search stays ground-first", () => {
    const cfg = { domain: "blocks" as const, blocks: 4, balls: 3, locations: 6, trucks: 2, packages: 2 };
    const r = runPlanJob({ kind: "plan", cfg, mode: "lifted", strategy: "astar-lmcut", cap: 1000, ffRule: "first" });
    if (r.kind !== "plan") throw new Error();
    expect(r.run.plan).toHaveLength(4);
    expect(() => runPlanJob({ kind: "plan", cfg, mode: "lifted", strategy: "ucs", cap: 1000, ffRule: "first" })).toThrow(/ground-first/);
  });
});
