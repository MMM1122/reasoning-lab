import { describe, expect, it } from "vitest";
import { ecbs, ecbsRows, focalLow, focalPick, ECBS_WEIGHTS } from "@/lib/algorithms/ecbs";
import { cbsTrace } from "@/lib/algorithms/cbsTree";
import { bfsFrom, conflicts, mapfInstance, steps4, MAPF_AGENTS } from "@/lib/algorithms/mapf";
import { parseMap } from "@/lib/algorithms/jps";
import { ECBS_RECORDED } from "@/labs/search/EcbsLab";

describe("bounded-suboptimal conflict-based search", () => {
  it("the focal list takes the fewest conflicts among entries within w of the best lower bound", () => {
    const entries = [
      { id: 1, lb: 20, cost: 20, conflicts: 5 },
      { id: 2, lb: 22, cost: 29, conflicts: 1 },
      { id: 3, lb: 24, cost: 30, conflicts: 0 },
      { id: 4, lb: 21, cost: 31, conflicts: 0 },
    ];
    expect(focalPick(entries, 1.5).id).toBe(3);
    expect(focalPick(entries, 1).id).toBe(1);
    expect(focalPick(entries, 1.6).id).toBe(3);
    // at 1.55 node 4 joins the focal list, but node 3 has as few conflicts and costs less
    expect(focalPick(entries, 1.55).id).toBe(3);
    expect(focalPick(entries, 2).id).toBe(3);
  });

  it("the low level detours around another agent's path when the bound allows it", () => {
    // a 3 × 3 open grid: agent 0 crosses the middle row; agent 1 could go straight down the middle column
    const map = parseMap(["S..", "...", "..G"]);
    const inst = { map, starts: [3, 1], goals: [5, 7] };
    const others = [[3, 4, 5]];
    const d1 = bfsFrom(map, 7);
    const exact = focalLow(inst, 1, [], others, 1, d1, { n: 0 })!;
    expect(exact.path).toHaveLength(3);
    expect(exact.lb).toBe(2);
    // with w = 2 it may wait or go around to avoid (1, 1) at time 1
    const loose = focalLow(inst, 1, [], others, 2, d1, { n: 0 })!;
    expect(conflicts([others[0], loose.path])).toEqual([]);
    expect(loose.path.length - 1).toBeLessThanOrEqual(2 * loose.lb);
    expect(loose.lb).toBe(2);
  });

  it("every plan is legal, conflict-free and within w of the optimum; w = 1 is optimal", () => {
    for (let di = 0; di < 4; di++)
      for (const k of MAPF_AGENTS.slice(0, 3))
        for (let s = 0; s < 5; s++) {
          const inst = mapfInstance(di, k, s);
          const opt = cbsTrace(inst, "cardinal");
          if (opt.solution === null) continue;
          const best = opt.nodes[opt.solution].cost;
          for (const w of ECBS_WEIGHTS) {
            const r = ecbs(inst, w);
            if (r.solution === null) continue;
            const n = r.nodes[r.solution];
            expect(conflicts(n.paths)).toEqual([]);
            n.paths.forEach((p, a) => {
              expect(p[0]).toBe(inst.starts[a]);
              expect(p[p.length - 1]).toBe(inst.goals[a]);
              p.forEach((c, t) => t && expect(steps4(inst.map, p[t - 1])).toContain(c));
            });
            expect(n.lb).toBeLessThanOrEqual(best);
            expect(n.cost).toBeLessThanOrEqual(w * best + 1e-9);
            if (w === 1) expect(n.cost).toBe(best);
            for (const snap of r.snapshots) expect(r.nodes[snap.node].cost).toBeLessThanOrEqual(w * snap.minLb + 1e-9);
          }
        }
  }, 300000);

  it("the recorded table", () => {
    const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
    const rows = [0, 1, 2, 3].flatMap((di) => MAPF_AGENTS.flatMap((k) => ecbsRows(di, k)));
    expect(rows.map((r) => Object.fromEntries(Object.entries(r).map(([a, v]) => [a, r4(v)])))).toEqual(ECBS_RECORDED);
    const d = ECBS_RECORDED.find((r) => r.density === 0.3 && r.agents === 8 && r.w === 2)!;
    expect([d.solved, d.compared]).toEqual([50, 27]);
    expect(d.meanRatio).toBeLessThan(1.1);
    expect(Math.max(...ECBS_RECORDED.map((r) => r.worstRatio / r.w))).toBeLessThanOrEqual(1);
  }, 900000);
});
