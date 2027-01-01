import { describe, expect, it } from "vitest";
import { biAstar, biRow, uniAstar } from "@/lib/algorithms/biAstar";
import { astarGrid, parseMap, randomMap, JPS_DENSITIES, type GridMap } from "@/lib/algorithms/jps";
import { BI_RECORDED } from "@/labs/search/BiAstarLab";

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

describe("bidirectional A*", () => {
  it("returns optimal, legal paths from start to goal, with and without the heuristic (3 sizes, 360 maps)", () => {
    for (const size of [8, 16, 32])
      for (let di = 0; di < JPS_DENSITIES.length; di++)
        for (let m = 0; m < 30; m++) {
          const map = randomMap(di, m, size);
          const opt = astarGrid(map).cost;
          for (const informed of [true, false]) {
            const b = biAstar(map, informed);
            if (opt === Infinity) {
              expect(b.cost).toBe(Infinity);
              continue;
            }
            expect(b.cost).toBeCloseTo(opt, 9);
            expect(b.path[0]).toBe(map.start);
            expect(b.path[b.path.length - 1]).toBe(map.goal);
            expect(pathCost(map, b.path)).toBeCloseTo(b.cost, 9);
            expect(b.firstMeetCost).toBeGreaterThanOrEqual(b.cost - 1e-9);
          }
        }
  });

  it("one-directional A* and uniform-cost search agree with the reference A*", () => {
    for (let m = 0; m < 20; m++) {
      const map = randomMap(3, m);
      expect(uniAstar(map).cost).toBe(astarGrid(map).cost);
      expect(uniAstar(map, false).cost).toBeCloseTo(astarGrid(map).cost, 9);
    }
  });

  it("the expansion sequence is the two orders interleaved", () => {
    const b = biAstar(randomMap(2, 4));
    expect(b.sequence.filter((x) => x.forward).map((x) => x.cell)).toEqual(b.orderF);
    expect(b.sequence.filter((x) => !x.forward).map((x) => x.cell)).toEqual(b.orderB);
    expect(b.sequence).toHaveLength(b.expanded);
  });

  it("a walled-off goal is detected by whichever side runs out first", () => {
    const map = parseMap(["S....", ".....", "...##", "...#G"]);
    const b = biAstar(map);
    expect(b.cost).toBe(Infinity);
    expect(b.backward).toBe(1);
    expect(uniAstar(map).expanded).toBeGreaterThan(b.expanded);
  });

  it("on an open grid bidirectional uniform-cost search expands fewer cells than uniform-cost search", () => {
    const map = randomMap(0, 0);
    expect(biAstar(map, false).expanded).toBeLessThan(uniAstar(map, false).expanded);
    expect(uniAstar(map, false).expanded).toBe(map.w * map.h);
  });

  it("the recorded table matches a fresh computation", () => {
    BI_RECORDED.forEach((rec, di) => {
      const r = biRow(di);
      for (const k of Object.keys(rec) as (keyof typeof rec)[]) expect(r[k]).toBeCloseTo(rec[k], 4);
      expect(r.costMismatch).toBe(0);
    });
  }, 120000);
});
