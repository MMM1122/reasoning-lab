import { describe, expect, it } from "vitest";
import { astarGrid, jps, jpsRow, octile, parseMap, randomMap, JPS_DENSITIES, type GridMap } from "@/lib/algorithms/jps";
import { JPS_RECORDED } from "@/labs/search/JpsLab";

/** Check that consecutive path cells are legal moves (no corner cutting) and add up their cost. */
function pathCost(map: GridMap, path: number[]): number {
  let cost = 0;
  for (let k = 1; k < path.length; k++) {
    const [x0, y0, x1, y1] = [path[k - 1] % map.w, Math.floor(path[k - 1] / map.w), path[k] % map.w, Math.floor(path[k] / map.w)];
    const dx = x1 - x0;
    const dy = y1 - y0;
    expect(Math.max(Math.abs(dx), Math.abs(dy))).toBe(1);
    expect(map.blocked[path[k]]).toBe(0);
    if (dx && dy) {
      expect(map.blocked[y0 * map.w + x1]).toBe(0);
      expect(map.blocked[y1 * map.w + x0]).toBe(0);
    }
    cost += dx && dy ? Math.SQRT2 : 1;
  }
  return cost;
}

describe("jump point search against A*", () => {
  it("the octile distance is the exact cost on an empty grid", () => {
    const map = parseMap(["S.......", "........", "........", ".......G"]);
    expect(octile(map, map.start, map.goal)).toBeCloseTo(4 + 3 * Math.SQRT2, 12);
    expect(astarGrid(map).cost).toBeCloseTo(octile(map, map.start, map.goal), 12);
    expect(jps(map).cost).toBeCloseTo(octile(map, map.start, map.goal), 12);
  });

  it("both return legal paths whose length is their reported cost", () => {
    for (let m = 0; m < 10; m++) {
      const map = randomMap(2, m);
      for (const r of [astarGrid(map), jps(map)]) {
        if (r.cost === Infinity) continue;
        expect(r.path[0]).toBe(map.start);
        expect(r.path[r.path.length - 1]).toBe(map.goal);
        expect(pathCost(map, r.path)).toBeCloseTo(r.cost, 9);
      }
    }
  });

  it("the two costs agree on 2,000 random maps of four densities and three sizes", () => {
    let checked = 0;
    for (const size of [8, 16, 24]) for (let di = 0; di < JPS_DENSITIES.length; di++) for (let m = 0; m < 167; m++) {
      const map = randomMap(di, m, size);
      const a = astarGrid(map);
      const j = jps(map);
      if (a.cost === Infinity) expect(j.cost).toBe(Infinity);
      else expect(j.cost).toBeCloseTo(a.cost, 9);
      checked++;
    }
    expect(checked).toBeGreaterThanOrEqual(2000);
  });

  it("corner cutting is not allowed: a diagonal gap between two walls is closed", () => {
    const map = parseMap(["S#", "#G"]);
    expect(astarGrid(map).cost).toBe(Infinity);
    expect(jps(map).cost).toBe(Infinity);
  });

  it("on an empty map jump point search expands only the start and the goal", () => {
    const map = randomMap(0, 0);
    const r = jps(map);
    expect(r.expanded).toBe(2);
    expect(r.jumpPoints).toEqual([map.goal]);
    expect(astarGrid(map).expanded).toBe(map.w);
  });

  it("a wall creates a forced neighbour: a straight jump stops beside the wall's end", () => {
    // moving right along row 1, the cell after the wall's end in row 0 is free while the one diagonally behind is blocked
    const map = parseMap(["..#...", "S.....", "......", ".....G"]);
    const r = jps(map);
    expect(r.jumpPoints).toContain(1 * 6 + 3);
  });

  it("the recorded comparison table matches a fresh computation", () => {
    JPS_RECORDED.forEach((rec, di) => {
      const r = jpsRow(di);
      expect(r.reachable).toBe(rec.reachable);
      expect(r.cost).toBeCloseTo(rec.cost, 4);
      for (const k of ["expanded", "generated", "tests"] as const) {
        expect(r.astar[k]).toBeCloseTo(rec.astar[k], 4);
        expect(r.jps[k]).toBeCloseTo(rec.jps[k], 4);
      }
      expect([r.fewerExpanded, r.fewerTests, r.costMismatch]).toEqual([rec.fewerExpanded, rec.fewerTests, 0]);
    });
  });
});
