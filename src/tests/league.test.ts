import { describe, expect, it } from "vitest";
import { randomBlocks, randomGripper, randomRoad } from "@/lib/algorithms/instances";
import { runLeague, LEAGUE_GUIDES, leagueInstance, leagueSweep } from "@/lib/algorithms/league";
import { groundReachable, toProblem } from "@/lib/algorithms/schemas";
import { plan, simulatePlan, satisfiesGoal } from "@/lib/algorithms/planning";
import { runPlanJob } from "@/lib/simulation/planJobs";

const cfg = { domain: "blocks" as const, blocks: 4, balls: 3, locations: 6, trucks: 2, packages: 2 };

describe("seeded random instances", () => {
  it("are reproducible and differ across seeds", () => {
    expect(randomBlocks(5, 3)).toEqual(randomBlocks(5, 3));
    expect(randomGripper(3, 3)).toEqual(randomGripper(3, 3));
    expect(randomRoad(6, 2, 2, 3)).toEqual(randomRoad(6, 2, 2, 3));
    const inits = new Set([1, 2, 3, 4, 5, 6].map((s) => JSON.stringify([randomBlocks(5, s).init, randomBlocks(5, s).goal])));
    expect(inits.size).toBeGreaterThan(3);
  });

  it("start with the goal not yet satisfied and are solvable", () => {
    for (const make of [(s: number) => randomBlocks(4, s), (s: number) => randomGripper(3, s), (s: number) => randomRoad(5, 2, 2, s)]) {
      for (let seed = 1; seed <= 8; seed++) {
        const d = make(seed);
        const p = toProblem(d, groundReachable(d));
        expect(satisfiesGoal(new Set(p.init), p.goal)).toBe(false);
        const r = plan(p, "astar-lmcut", 5000);
        expect(r.plan).not.toBeNull();
        expect(satisfiesGoal(new Set(simulatePlan(p.init, r.plan!).at(-1)!), p.goal)).toBe(true);
      }
    }
  });

  it("blocks states are physically consistent: each block has exactly one support and clear blocks have nothing on them", () => {
    for (let seed = 1; seed <= 10; seed++) {
      const d = randomBlocks(5, seed);
      for (const b of d.objects.block) {
        const supports = d.init.filter((f) => f.startsWith(`On(${b},`) || f === `OnTable(${b})`);
        expect(supports).toHaveLength(1);
        const above = d.init.filter((f) => f.startsWith("On(") && f.endsWith(`,${b})`));
        expect(above.length + (d.init.includes(`Clear(${b})`) ? 1 : 0)).toBe(1);
      }
    }
  });
});

describe("heuristic league", () => {
  const report = runLeague(cfg, LEAGUE_GUIDES, [1, 2, 3, 4, 5, 6, 7, 8], 3000);

  it("runs every guide on every seed, on the same instance", () => {
    expect(report.rows).toHaveLength(8 * LEAGUE_GUIDES.length);
    expect(leagueInstance(cfg, 4)).toEqual(randomBlocks(4, 4));
  });

  it("admissible guides all return shortest plans, equal to BFS", () => {
    for (const seed of report.seeds) {
      const rs = report.rows.filter((r) => r.seed === seed);
      const bfs = rs.find((r) => r.guide === "bfs")!;
      for (const r of rs.filter((r) => r.guide !== "astar-hff")) expect(r.length).toBe(bfs.length);
      expect(rs[0].optimal).toBe(bfs.length);
    }
    for (const s of report.summary.filter((s) => s.admissible)) expect(s.optimalCount).toBe(s.solved);
  });

  it("informed admissible guides expand fewer states than BFS on average, and LM-cut fewer than h_max", () => {
    const mean = (g: string) => report.summary.find((s) => s.guide === g)!.meanExpandedCommon!;
    expect(mean("astar-hmax")).toBeLessThan(mean("bfs"));
    expect(mean("astar-lmcut")).toBeLessThanOrEqual(mean("astar-hmax"));
    expect(report.winner).not.toBe("bfs");
    expect(report.common).toEqual(report.seeds);
  });

  it("counts h_FF plans that are longer than the shortest", () => {
    const big = runLeague({ ...cfg, blocks: 5 }, ["bfs", "astar-hff"], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 3000);
    const ff = big.summary.find((s) => s.guide === "astar-hff")!;
    const longer = big.rows.filter((r) => r.guide === "astar-hff" && r.length! > r.optimal!).length;
    expect(ff.optimalCount).toBe(ff.solved - longer);
    expect(longer).toBeGreaterThan(0);
  });

  it("averages only over seeds every guide solved", () => {
    const capped = runLeague({ ...cfg, blocks: 5 }, ["bfs", "astar-lmcut"], [1, 2, 3, 4, 5, 6], 60);
    const bfs = capped.summary.find((s) => s.guide === "bfs")!;
    expect(bfs.solved).toBeLessThan(6);
    expect(capped.common.length).toBe(bfs.solved);
    const lm = capped.rows.filter((r) => r.guide === "astar-lmcut" && capped.common.includes(r.seed));
    const mean = lm.length ? lm.reduce((a, r) => a + r.expanded, 0) / lm.length : null;
    expect(capped.summary.find((s) => s.guide === "astar-lmcut")!.meanExpandedCommon).toBe(mean);
  });

  it("runs as a worker job with progress", () => {
    const seen: number[] = [];
    const r = runPlanJob({ kind: "league", cfg, guides: ["bfs", "astar-hmax"], seeds: [1, 2, 3], cap: 3000 }, (d) => seen.push(d));
    expect(r.kind).toBe("league");
    expect(seen).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe("numbers quoted in question planning-19", () => {
  it("5 random blocks, seeds 1–10", () => {
    const r = runLeague({ ...cfg, blocks: 5 }, ["bfs", "astar-hmax", "astar-lmcut", "astar-hff"], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 3000);
    const s = Object.fromEntries(r.summary.map((x) => [x.guide, x]));
    expect(r.common).toHaveLength(10);
    expect(s["bfs"].meanExpandedCommon).toBeCloseTo(223.7, 1);
    expect(s["astar-hmax"].meanExpandedCommon).toBeCloseTo(22.1, 1);
    expect(s["astar-lmcut"].meanExpandedCommon).toBeCloseTo(6.5, 1);
    expect(s["astar-hff"].meanExpandedCommon).toBeCloseTo(6.0, 1);
    expect(s["astar-hff"].optimalCount).toBe(8);
    expect(r.winner).toBe("astar-hff");
  });
});

describe("league size sweep", () => {
  it("matches the league run at each size, and reports progress over all sizes", () => {
    const seen: number[] = [];
    const sw = leagueSweep(cfg, ["bfs", "astar-lmcut"], [1, 2, 3], 3000, [3, 4], (d, t) => seen.push(d / t));
    expect(sw.dimension).toBe("blocks");
    expect(sw.points).toHaveLength(4);
    for (const size of [3, 4]) {
      const r = runLeague({ ...cfg, blocks: size }, ["bfs", "astar-lmcut"], [1, 2, 3], 3000);
      for (const s of r.summary) {
        const p = sw.points.find((q) => q.size === size && q.guide === s.guide)!;
        expect(p.meanExpanded).toBe(s.meanExpandedCommon);
        expect(p.solved).toBe(s.solved);
        expect(p.common).toBe(r.common.length);
      }
    }
    expect(seen).toHaveLength(12);
    expect(seen.at(-1)).toBe(1);
    expect([...seen].sort((a, b) => a - b)).toEqual(seen);
  });

  it("varies balls for the robot and packages for the road", () => {
    const g = leagueSweep({ ...cfg, domain: "gripper" }, ["astar-hmax"], [1], 3000, [2, 3]);
    expect(g.dimension).toBe("balls");
    const r = leagueSweep({ ...cfg, domain: "road", locations: 5, trucks: 1 }, ["astar-hmax"], [1], 3000, [1, 2]);
    expect(r.dimension).toBe("packages");
    expect(r.points.map((p) => p.size)).toEqual([1, 2]);
  });

  it("the gap between BFS and LM-cut widens with the number of blocks", () => {
    const sw = leagueSweep(cfg, ["bfs", "astar-lmcut"], [1, 2, 3, 4, 5], 3000, [3, 4, 5]);
    const ratio = (n: number) => sw.points.find((p) => p.size === n && p.guide === "bfs")!.meanExpanded! / sw.points.find((p) => p.size === n && p.guide === "astar-lmcut")!.meanExpanded!;
    expect(ratio(4)).toBeGreaterThan(ratio(3));
    expect(ratio(5)).toBeGreaterThan(ratio(4));
  });
});
