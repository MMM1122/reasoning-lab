import { describe, expect, it } from "vitest";
import { Lpa, lpaRow, scenarioCells, LPA_SCENARIOS } from "@/lib/algorithms/lpa";
import { astarGrid, parseMap, randomMap, JPS_DENSITIES, type GridMap } from "@/lib/algorithms/jps";
import { mulberry32 } from "@/lib/random/rng";
import { LPA_RECORDED } from "@/labs/search/LpaLab";

function pathCost(map: GridMap, path: number[]): number {
  let cost = 0;
  for (let k = 1; k < path.length; k++) {
    const dx = (path[k] % map.w) - (path[k - 1] % map.w);
    const dy = Math.floor(path[k] / map.w) - Math.floor(path[k - 1] / map.w);
    expect(Math.max(Math.abs(dx), Math.abs(dy))).toBe(1);
    expect(map.blocked[path[k]]).toBe(0);
    if (dx && dy) expect(map.blocked[path[k - 1] + dx] + map.blocked[path[k - 1] + dy * map.w]).toBe(0);
    cost += dx && dy ? Math.SQRT2 : 1;
  }
  return cost;
}

const sameCost = (a: number, b: number) => (a === Infinity ? b === Infinity : Math.abs(a - b) < 1e-9);

describe("Lifelong Planning A*", () => {
  it("the first search finds the same cost as A* (200 maps)", () => {
    for (let di = 0; di < JPS_DENSITIES.length; di++)
      for (let m = 0; m < 50; m++) {
        const map = randomMap(di, m);
        const r = new Lpa(map).computeShortestPath();
        expect(sameCost(r.cost, astarGrid(map).cost)).toBe(true);
        if (r.cost < Infinity) expect(pathCost(map, r.path)).toBeCloseTo(r.cost, 9);
      }
  });

  it("five successive random batches of changes are each repaired to A*'s cost (three sizes, 90 maps)", () => {
    for (const size of [10, 18, 32])
      for (let m = 0; m < 30; m++) {
        const lpa = new Lpa(randomMap(1 + (m % 3), m, size));
        lpa.computeShortestPath();
        const rng = mulberry32(900 + 31 * size + m);
        for (let batch = 0; batch < 5; batch++) {
          const cells = new Set<number>();
          const k = 1 + Math.floor(rng() * 6);
          while (cells.size < k) {
            const c = Math.floor(rng() * size * size);
            if (c !== lpa.map.start && c !== lpa.map.goal) cells.add(c);
          }
          lpa.toggle([...cells]);
          const r = lpa.computeShortestPath();
          const after = { ...lpa.map, blocked: lpa.map.blocked.slice() };
          expect(sameCost(r.cost, astarGrid(after).cost)).toBe(true);
          if (r.cost < Infinity) expect(pathCost(after, r.path)).toBeCloseTo(r.cost, 9);
        }
      }
  });

  it("after a repair the goal and every cell on its path are locally consistent", () => {
    const lpa = new Lpa(randomMap(2, 4));
    const first = lpa.computeShortestPath();
    lpa.toggle(scenarioCells(lpa.map, first.path, 0, 4));
    const r = lpa.computeShortestPath();
    for (const c of r.path) expect(lpa.consistent(c)).toBe(true);
  });

  it("blocking the only gap cuts the goal off, and freeing it again restores the old cost", () => {
    const map = parseMap(["S.#..", "..#..", ".....", "..#..", "..#.G"]);
    const lpa = new Lpa(map);
    const before = lpa.computeShortestPath().cost;
    const gap = 2 * 5 + 2;
    lpa.toggle([gap]);
    expect(lpa.computeShortestPath().cost).toBe(Infinity);
    lpa.toggle([gap]);
    expect(lpa.computeShortestPath().cost).toBeCloseTo(before, 12);
  });

  it("a change that no shortest route uses costs only a few pops", () => {
    const map = parseMap(["S.......", "........", "........", ".......G"]);
    const lpa = new Lpa(map);
    lpa.computeShortestPath();
    lpa.toggle([3 * 8]);
    const r = lpa.computeShortestPath();
    expect(r.pops.length).toBeLessThanOrEqual(2);
    expect(r.cost).toBeCloseTo(4 + 3 * Math.SQRT2, 12);
  });

  it("scenario cells are seeded and stay inside their region", () => {
    const map = randomMap(2, 4);
    const path = new Lpa(map).computeShortestPath().path;
    LPA_SCENARIOS.forEach((s, si) => {
      const a = scenarioCells(map, path, si, 4);
      expect(a).toEqual(scenarioCells(map, path, si, 4));
      expect(a).toHaveLength(s.count);
      expect(a).not.toContain(map.start);
      expect(a).not.toContain(map.goal);
      if (s.region === "path") for (const c of a) expect(path).toContain(c);
      if (s.region === "start") for (const c of a) expect(Math.max(c % 32, Math.floor(c / 32))).toBeLessThanOrEqual(7);
    });
  });

  it("the recorded table matches a fresh computation", () => {
    LPA_RECORDED.forEach((rec, si) => {
      const r = lpaRow(si);
      expect([r.region, r.count, r.maps, r.stillReachable, r.repairCheaper, r.costChanged, r.costMismatch]).toEqual([rec.region, rec.count, rec.maps, rec.stillReachable, rec.repairCheaper, rec.costChanged, 0]);
      for (const k of ["repair", "scratch", "under"] as const) expect(r[k]).toBeCloseTo(rec[k], 4);
    });
  }, 120000);
});
