import { describe, expect, it } from "vitest";
import { araRow, araStar, costWithin, plainAstar, restartedWeighted, ARA_WEIGHTS } from "@/lib/algorithms/araStar";
import { astarGrid, parseMap, randomMap, JPS_DENSITIES, type GridMap } from "@/lib/algorithms/jps";
import { ARA_RECORDED } from "@/labs/search/AraLab";

function pathCost(map: GridMap, path: number[]): number {
  let cost = 0;
  for (let k = 1; k < path.length; k++) {
    const dx = (path[k] % map.w) - (path[k - 1] % map.w);
    const dy = Math.floor(path[k] / map.w) - Math.floor(path[k - 1] / map.w);
    expect(Math.max(Math.abs(dx), Math.abs(dy))).toBe(1);
    expect(map.blocked[path[k]]).toBe(0);
    cost += dx && dy ? Math.SQRT2 : 1;
  }
  return cost;
}

describe("Anytime Repairing A*", () => {
  it("every pass's path respects its bound, costs never rise, and the last pass is optimal (400 maps of three sizes)", () => {
    for (const size of [12, 20, 32]) for (let di = 0; di < JPS_DENSITIES.length; di++) for (let m = 0; m < 34; m++) {
      const map = randomMap(di, m, size);
      const opt = astarGrid(map).cost;
      const a = araStar(map);
      if (opt === Infinity) {
        expect(a[a.length - 1].cost).toBe(Infinity);
        continue;
      }
      for (const [k, p] of a.entries()) {
        expect(p.cost).toBeLessThanOrEqual(p.bound * opt + 1e-9);
        expect(p.bound).toBeLessThanOrEqual(p.weight + 1e-12);
        expect(pathCost(map, p.path)).toBeLessThanOrEqual(p.cost + 1e-9);
        if (k) expect(p.cost).toBeLessThanOrEqual(a[k - 1].cost + 1e-12);
      }
      expect(a[a.length - 1].bound).toBeCloseTo(1, 12);
      expect(a[a.length - 1].cost).toBeCloseTo(opt, 9);
    }
  });

  it("the first pass of ARA* is exactly the first restarted search", () => {
    for (let m = 0; m < 10; m++) {
      const map = randomMap(2, m);
      const [a] = araStar(map);
      const [r] = restartedWeighted(map);
      expect(a.order).toEqual(r.order);
      expect([a.cost, a.bound]).toEqual([r.cost, r.bound]);
    }
  });

  it("a pass whose weight is above the bound already proved expands nothing", () => {
    const a = araStar(randomMap(2, 0));
    expect(a.map((p) => p.weight)).toEqual(ARA_WEIGHTS);
    expect(a[0].bound).toBeLessThan(ARA_WEIGHTS[1]);
    expect(a[1].expanded).toBe(0);
    expect(a[1].cost).toBe(a[0].cost);
  });

  it("on an open grid the first pass is already proved optimal", () => {
    const map = parseMap(["S.....", "......", "......", ".....G"]);
    const a = araStar(map);
    expect(a).toHaveLength(1);
    expect(a[0].bound).toBe(1);
    expect(a[0].cost).toBeCloseTo(2 + 3 * Math.SQRT2, 12);
  });

  it("plain A* and a lone weight-1 pass agree with the reference A*", () => {
    for (let m = 0; m < 20; m++) {
      const map = randomMap(3, m);
      expect(plainAstar(map).cost).toBe(astarGrid(map).cost);
    }
  });

  it("costWithin reports only passes finished within the budget", () => {
    const a = araStar(randomMap(2, 4));
    expect(costWithin(a, a[0].cumulative - 1)).toBe(Infinity);
    expect(costWithin(a, a[0].cumulative)).toBe(a[0].cost);
    expect(costWithin(a, Infinity)).toBe(a[a.length - 1].cost);
  });

  it("the recorded table matches a fresh computation", () => {
    ARA_RECORDED.forEach((rec, di) => {
      const r = araRow(di);
      for (const k of Object.keys(rec) as (keyof typeof rec)[]) expect(r[k]).toBeCloseTo(rec[k], 4);
      expect([r.boundViolations, r.costMismatch]).toEqual([0, 0]);
    });
  });
});
