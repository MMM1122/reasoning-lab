import { describe, expect, it } from "vitest";
import { astarWalk, dstarRow, dstarWalk, type Walk } from "@/lib/algorithms/dstarLite";
import { astarGrid, octile, parseMap, randomMap, type GridMap } from "@/lib/algorithms/jps";
import { DSTAR_INDEX_TIE_WALK, DSTAR_RECORDED } from "@/labs/search/DstarLab";

/** The walk is a chain of legal moves on the true map, ending at the goal, whose length is the reported one. */
function checkWalk(map: GridMap, w: Walk) {
  let len = 0;
  for (let k = 1; k < w.steps.length; k++) {
    const a = w.steps[k - 1].cell;
    const b = w.steps[k].cell;
    const dx = (b % map.w) - (a % map.w);
    const dy = Math.floor(b / map.w) - Math.floor(a / map.w);
    expect(Math.max(Math.abs(dx), Math.abs(dy))).toBe(1);
    expect(map.blocked[b]).toBe(0);
    if (dx && dy) expect(map.blocked[a + dx] + map.blocked[a + dy * map.w]).toBe(0);
    len += dx && dy ? Math.SQRT2 : 1;
  }
  expect(len).toBeCloseTo(w.walked, 9);
  expect(w.steps[w.steps.length - 1].cell).toBe(map.goal);
}

describe("D* Lite robot", () => {
  it("with full knowledge of an open map it walks the shortest path and never replans", () => {
    const map = parseMap(["S.....", "......", "......", ".....G"]);
    const w = dstarWalk(map, 1);
    expect(w.replans).toBe(0);
    expect(w.walked).toBeCloseTo(octile(map, map.start, map.goal), 12);
  });

  it("both robots reach every reachable goal with legal walks, and know when there is no way through (3 sizes, 180 maps)", () => {
    for (const size of [10, 18, 32])
      for (const di of [1, 2, 3])
        for (let m = 0; m < 20; m++) {
          const map = randomMap(di, m, size);
          const reachable = astarGrid(map).cost < Infinity;
          for (const radius of [1, 3]) {
            for (const w of [dstarWalk(map, radius), astarWalk(map, radius)]) {
              expect(w.reached).toBe(reachable);
              if (reachable) {
                checkWalk(map, w);
                expect(w.walked).toBeGreaterThanOrEqual(astarGrid(map).cost - 1e-9);
              }
            }
          }
        }
  });

  it("only walls are learned, and only within the sensing radius of the robot's cells", () => {
    const map = randomMap(2, 4);
    const w = dstarWalk(map, 1);
    const visited = w.steps.map((s) => s.cell);
    w.belief.forEach((b, i) => {
      if (!b) return;
      expect(map.blocked[i]).toBe(1);
      expect(visited.some((c) => Math.max(Math.abs((c % 32) - (i % 32)), Math.abs(Math.floor(c / 32) - Math.floor(i / 32))) <= 1)).toBe(true);
    });
  });

  it("k_m grows by the octile distance between successive repairs", () => {
    const map = randomMap(2, 4);
    const w = dstarWalk(map, 1);
    let last = map.start;
    let km = 0;
    for (const s of w.steps.slice(1)) {
      if (s.discovered.length) {
        km += octile(map, last, s.cell);
        last = s.cell;
      }
      expect(s.km).toBeCloseTo(km, 9);
    }
  });

  it("the expansions per step add up to the total", () => {
    const map = randomMap(3, 2);
    for (const w of [dstarWalk(map, 1), astarWalk(map, 1)]) expect(w.steps.reduce((s, x) => s + x.work, 0)).toBe(w.work);
  });

  it("ties going to the lower index lengthen D* Lite's walks at 20% obstacles, radius 1", () => {
    expect(dstarRow(2, 0, 100, "index").dstarWalked).toBeCloseTo(DSTAR_INDEX_TIE_WALK, 4);
  }, 120000);

  it("the recorded table matches a fresh computation", () => {
    DSTAR_RECORDED.forEach((rec, k) => {
      const r = dstarRow(1 + Math.floor(k / 2), k % 2);
      for (const key of Object.keys(rec) as (keyof typeof rec)[]) expect(r[key]).toBeCloseTo(rec[key], 4);
      expect(r.failed).toBe(0);
    });
  }, 240000);
});
