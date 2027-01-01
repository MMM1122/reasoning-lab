import { describe, expect, it } from "vitest";
import { astarCounted, fringeRow, fringeSearch, idaTable } from "@/lib/algorithms/fringe";
import { distancesFrom } from "@/lib/algorithms/alt";
import { astarGrid, octile, parseMap, randomMap, JPS_DENSITIES } from "@/lib/algorithms/jps";
import { FRINGE_RECORDED } from "@/labs/search/FringeLab";

describe("fringe search", () => {
  it("returns optimal, legal paths on 360 maps of three sizes", () => {
    for (const size of [8, 16, 32])
      for (let di = 0; di < JPS_DENSITIES.length; di++)
        for (let m = 0; m < 30; m++) {
          const map = randomMap(di, m, size);
          const opt = astarGrid(map).cost;
          const f = fringeSearch(map);
          if (opt === Infinity) {
            expect(f.cost).toBe(Infinity);
            continue;
          }
          expect(f.cost).toBeCloseTo(opt, 9);
          expect(f.path[0]).toBe(map.start);
          expect(f.path[f.path.length - 1]).toBe(map.goal);
          expect(astarCounted(map).cost).toBeCloseTo(opt, 9);
        }
  });

  it("thresholds rise strictly, never pass the optimal cost, and the last pass reaches the goal", () => {
    const map = randomMap(2, 4);
    const f = fringeSearch(map);
    for (let p = 1; p < f.passes.length; p++) expect(f.passes[p].limit).toBeGreaterThan(f.passes[p - 1].limit);
    expect(f.passes[f.passes.length - 1].limit).toBeLessThanOrEqual(f.cost + 1e-9);
    expect(f.passes[0].limit).toBeCloseTo(octile(map, map.start, map.goal), 9);
    expect(f.passes.reduce((a, p) => a + p.visits, 0)).toBe(f.visits);
  });

  it("expands exactly the cells A* must (f below the optimal cost) plus some ties at it", () => {
    for (let di = 1; di < 4; di++)
      for (let m = 0; m < 20; m++) {
        const map = randomMap(di, m);
        const a = astarCounted(map);
        if (a.cost === Infinity) continue;
        const f = fringeSearch(map);
        const g = distancesFrom(map, map.start).dist;
        const fOf = (c: number) => g[c] + octile(map, c, map.goal);
        const A = new Set(a.order);
        const F = new Set(f.order);
        for (const c of F) if (!A.has(c)) expect(fOf(c)).toBeCloseTo(a.cost, 9);
        for (const c of A) if (!F.has(c)) expect(fOf(c)).toBeCloseTo(a.cost, 9);
        expect(f.expanded).toBe(f.distinct);
      }
  });

  it("IDA* with a transposition table agrees on cost but expands far more", () => {
    const map = randomMap(2, 0);
    const i = idaTable(map);
    expect(i.capped).toBe(false);
    expect(i.cost).toBeCloseTo(astarGrid(map).cost, 9);
    expect(i.expanded).toBeGreaterThan(10 * fringeSearch(map).expanded);
  });

  it("proves a walled-off goal unreachable once the list runs empty", () => {
    const map = parseMap(["S....", ".....", "...##", "...#G"]);
    const f = fringeSearch(map);
    expect(f.cost).toBe(Infinity);
    expect(f.passes[f.passes.length - 1].fringe).toEqual([]);
    expect(f.distinct).toBe(16);
    expect(idaTable(map).cost).toBe(Infinity);
  });

  it("the recorded table matches a fresh computation", () => {
    FRINGE_RECORDED.forEach((rec, di) => {
      const r = fringeRow(di);
      for (const k of Object.keys(rec) as (keyof typeof rec)[]) expect(r[k]).toBeCloseTo(rec[k], 4);
      expect(r.costMismatch).toBe(0);
    });
  }, 120000);
});
