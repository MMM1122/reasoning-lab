import { describe, expect, it } from "vitest";
import { ALT_COUNTS, PLACEMENTS, altH, altQueries, altRow, astarWith, component, distancesFrom, landmarkSeed, placeLandmarks } from "@/lib/algorithms/alt";
import { astarGrid, octile, parseMap, randomMap, JPS_DENSITIES } from "@/lib/algorithms/jps";
import { moves } from "@/lib/algorithms/biAstar";
import { ALT_RECORDED } from "@/labs/search/AltLab";

describe("landmark (differential) heuristics", () => {
  it("uniform-cost distances agree with A* and are symmetric", () => {
    for (let m = 0; m < 5; m++) {
      const map = randomMap(2, m);
      const comp = component(map);
      const a = comp[3];
      const b = comp[comp.length - 4];
      const da = distancesFrom(map, a).dist;
      const db = distancesFrom(map, b).dist;
      expect(da[b]).toBeCloseTo(db[a], 9);
      expect(da[b]).toBeCloseTo(astarGrid({ ...map, start: a, goal: b }).cost, 9);
    }
  });

  it("the largest region is connected, closed under moves and no smaller than any other", () => {
    const map = parseMap(["S.#..", "..#..", "###..", "....G"]);
    const comp = component(map);
    expect(comp).toHaveLength(11); // columns 3–4 of rows 0–2, and all of row 3
    const inComp = new Set(comp);
    for (const c of comp) for (const [j] of moves(map, c)) expect(inComp.has(j)).toBe(true);
    expect(inComp.has(map.start)).toBe(false);
  });

  it("the heuristic never overestimates and is consistent, on every cell for many goals", () => {
    for (const di of [1, 2, 3])
      for (let m = 0; m < 4; m++) {
        const map = randomMap(di, m);
        const lm = placeLandmarks(map, 8, m % 2 ? "random" : "farthest", landmarkSeed(di, m));
        for (const [, g] of altQueries(map, di, m, 5)) {
          const truth = distancesFrom(map, g).dist;
          const h = altH(map, lm, 8, g);
          for (const s of component(map)) {
            expect(h(s)).toBeLessThanOrEqual(truth[s] + 1e-9);
            for (const [j, c] of moves(map, s)) expect(h(s)).toBeLessThanOrEqual(c + h(j) + 1e-9);
          }
        }
      }
  });

  it("landmark sets are nested and farthest-point picks are spread out", () => {
    const map = randomMap(2, 1);
    for (const p of PLACEMENTS) {
      const big = placeLandmarks(map, 8, p, landmarkSeed(2, 1));
      for (const k of ALT_COUNTS) expect(placeLandmarks(map, k, p, landmarkSeed(2, 1)).cells).toEqual(big.cells.slice(0, k));
    }
    // each farthest-point landmark is at least as far from the earlier ones as any cell is
    const f = placeLandmarks(map, 4, "farthest", landmarkSeed(2, 1));
    const comp = component(map);
    for (let l = 1; l < 4; l++) {
      const near = (c: number) => Math.min(...f.dist.slice(0, l).map((d) => d[c]));
      const chosen = near(f.cells[l]);
      for (const c of comp) expect(near(c)).toBeLessThanOrEqual(chosen + 1e-9);
    }
  });

  it("more landmarks never lower h, and A* with them returns the same cost", () => {
    const map = randomMap(3, 2);
    const lm = placeLandmarks(map, 8, "farthest", landmarkSeed(3, 2));
    for (const [s, g] of altQueries(map, 3, 2)) {
      const base = astarWith(map, s, g, (x) => octile(map, x, g));
      let prev = -1;
      for (const k of ALT_COUNTS) {
        const h = altH(map, lm, k, g)(s);
        expect(h).toBeGreaterThanOrEqual(prev - 1e-12);
        prev = h;
        expect(astarWith(map, s, g, altH(map, lm, k, g)).cost).toBeCloseTo(base.cost, 9);
      }
    }
  });

  it("on an empty map the octile distance is exact, so landmarks change nothing", () => {
    const map = randomMap(0, 0);
    const lm = placeLandmarks(map, 8, "random", landmarkSeed(0, 0));
    for (const [s, g] of altQueries(map, 0, 0)) {
      expect(astarWith(map, s, g, altH(map, lm, 8, g)).expanded).toBe(astarWith(map, s, g, (x) => octile(map, x, g)).expanded);
    }
  });

  it("the recorded table matches a fresh computation", () => {
    ALT_RECORDED.forEach((rec, di) => {
      const r = altRow(di);
      expect(r.density).toBe(JPS_DENSITIES[di]);
      expect(r.queries).toBe(rec.queries);
      expect(r.componentSize).toBeCloseTo(rec.componentSize, 1);
      r.cells.forEach((x, i) => {
        const y = rec.cells[i];
        expect([x.placement, x.k]).toEqual([y.placement, y.k]);
        expect(x.expanded).toBeCloseTo(y.expanded, 4);
        expect(x.accuracy).toBeCloseTo(y.accuracy, 4);
        expect(x.pre).toBeCloseTo(y.pre, 1);
        expect(x.payback).toBe(y.payback);
        expect(x.mismatch).toBe(0);
      });
    });
  }, 120000);
});
