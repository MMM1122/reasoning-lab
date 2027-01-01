import { describe, expect, it } from "vitest";
import { bfsFrom, cbs, conflicts, emptyBlocks, independent, mapfInstance, mapfRow, prioritized, spaceTimeAstar, steps4, sumOfCosts, MAPF_AGENTS, type MapfInstance } from "@/lib/algorithms/mapf";
import { parseMap } from "@/lib/algorithms/jps";
import { MAPF_RECORDED } from "@/labs/search/MapfLab";

const legal = (inst: MapfInstance, paths: number[][]) =>
  paths.every((p, a) => p[0] === inst.starts[a] && p[p.length - 1] === inst.goals[a] && p.every((c, t) => !inst.map.blocked[c] && (t === 0 || steps4(inst.map, p[t - 1]).includes(c))));

describe("multi-agent pathfinding", () => {
  it("counts vertex and edge conflicts, with agents staying on their goals", () => {
    expect(conflicts([[0, 1, 2], [2, 1, 0]])).toEqual([{ a: 0, b: 1, t: 1, kind: "vertex", cells: [1] }]);
    expect(conflicts([[0, 1], [1, 0]])).toEqual([{ a: 0, b: 1, t: 1, kind: "edge", cells: [0, 1] }]);
    // agent 0 parks on 1 at time 1; agent 1 passes 1 at time 2
    expect(conflicts([[0, 1], [3, 2, 1, 0]])).toEqual([{ a: 0, b: 1, t: 2, kind: "vertex", cells: [1] }]);
    expect(sumOfCosts([[0, 1], [3, 2, 1, 0]])).toBe(4);
  });

  it("space-time A* alone finds shortest paths, and waits around a reservation", () => {
    const map = parseMap(["S...", "...G"]);
    const d = bfsFrom(map, 7);
    expect(spaceTimeAstar(map, 0, 7, emptyBlocks(), d)).toHaveLength(d[0] + 1);
    // a corridor 0-1-2 with cell 1 reserved at time 1: the agent waits one step
    const line = parseMap(["S.G"]);
    const b = emptyBlocks();
    b.vertex.add(1 * 65 + 1);
    expect(spaceTimeAstar(line, 0, 2, b, bfsFrom(line, 2))).toEqual([0, 0, 1, 2]);
  });

  it("prioritized planning can fail in one order and succeed in the other, and can fail in both on a solvable instance", () => {
    const map = parseMap(["S..G", "#.##"]);
    const one: MapfInstance = { map, starts: [0, 2], goals: [1, 5] };
    expect(prioritized(one, [0, 1]).paths).toBeNull();
    expect(prioritized(one, [1, 0]).cost).toBe(4);
    // swapping agents 0 and 1 needs the pocket below cell 1
    const swap: MapfInstance = { map, starts: [0, 1], goals: [1, 0] };
    expect(prioritized(swap, [0, 1]).paths).toBeNull();
    expect(prioritized(swap, [1, 0]).paths).toBeNull();
    const c = cbs(swap);
    expect(c.cost).toBe(6);
    expect(conflicts(c.paths!)).toEqual([]);
    expect(legal(swap, c.paths!)).toBe(true);
  });

  it("seeded instances: distinct starts and goals; CBS and prioritized plans are legal and conflict-free, and CBS is never worse", () => {
    for (let di = 0; di < 4; di++)
      for (const k of MAPF_AGENTS.slice(0, 3))
        for (let s = 0; s < 8; s++) {
          const inst = mapfInstance(di, k, s);
          expect(new Set([...inst.starts]).size).toBe(k);
          expect(new Set([...inst.goals]).size).toBe(k);
          const ind = independent(inst);
          expect(legal(inst, ind.paths!)).toBe(true);
          const c = cbs(inst);
          const p = prioritized(inst);
          if (c.paths) {
            expect(legal(inst, c.paths)).toBe(true);
            expect(conflicts(c.paths)).toEqual([]);
            expect(c.cost).toBeGreaterThanOrEqual(ind.cost);
            if (!conflicts(ind.paths!).length) expect(c.cost).toBe(ind.cost);
          }
          if (p.paths) {
            expect(legal(inst, p.paths)).toBe(true);
            expect(conflicts(p.paths)).toEqual([]);
            if (c.paths) expect(p.cost).toBeGreaterThanOrEqual(c.cost);
          }
        }
  }, 120000);

  it("the recorded table", () => {
    const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
    const rows = [0, 1, 2, 3].flatMap((di) => MAPF_AGENTS.map((k) => mapfRow(di, k)));
    expect(rows.map((r) => Object.fromEntries(Object.entries(r).map(([a, v]) => [a, r4(v)])))).toEqual(MAPF_RECORDED);
    const d = MAPF_RECORDED.find((r) => r.density === 0.2 && r.agents === 6)!;
    expect([d.solved, d.prioFailed, d.indepFree, d.prioAbove]).toEqual([47, 6, 8, 18]);
  }, 300000);
});
