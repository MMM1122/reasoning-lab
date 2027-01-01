import { describe, expect, it } from "vitest";
import { anyAngleCase, anyAngleRow, euclid, lineOfSight, pathLength, smooth, thetaStar, visibilityShortest } from "@/lib/algorithms/anyAngle";
import { moves } from "@/lib/algorithms/biAstar";
import { parseMap, randomMap, JPS_DENSITIES } from "@/lib/algorithms/jps";
import { ANY_RECORDED } from "@/labs/search/AnyAngleLab";

/**
 * Brute-force line of sight: sample the segment densely and test the closed squares each point touches. The step
 * count is a multiple of 2·|dx| and 2·|dy| for every offset up to 4 (lcm 24), so points exactly on grid corners are hit.
 */
function losSampled(map: ReturnType<typeof parseMap>, a: number, b: number): boolean {
  const ax = (a % map.w) + 0.5, ay = Math.floor(a / map.w) + 0.5, bx = (b % map.w) + 0.5, by = Math.floor(b / map.w) + 0.5;
  const steps = 2400;
  for (let k = 0; k <= steps; k++) {
    const x = ax + ((bx - ax) * k) / steps;
    const y = ay + ((by - ay) * k) / steps;
    // cells whose closed square contains (x, y), with a tolerance for points on boundaries
    for (const cx of [Math.floor(x - 1e-9), Math.floor(x + 1e-9)])
      for (const cy of [Math.floor(y - 1e-9), Math.floor(y + 1e-9)])
        if (cx >= 0 && cy >= 0 && cx < map.w && cy < map.h && map.blocked[cy * map.w + cx]) return false;
  }
  return true;
}

describe("any-angle paths", () => {
  it("line of sight matches a dense sampling of the segment, corners included", () => {
    const map = parseMap(["S.#..", ".#...", "...#.", "#...G", "..#.."]);
    const free = [...map.blocked.keys()].filter((i) => !map.blocked[i]);
    let blockedPairs = 0;
    for (const a of free)
      for (const b of free) {
        const los = lineOfSight(map, a, b);
        expect(los).toBe(losSampled(map, a, b));
        expect(lineOfSight(map, b, a)).toBe(los);
        if (!los) blockedPairs++;
      }
    expect(blockedPairs).toBeGreaterThan(50);
    // a diagonal step needs both side cells free, as in the grid's moves
    const m2 = parseMap(["S#", ".G"]);
    expect(lineOfSight(m2, 0, 3)).toBe(false);
    expect(moves(m2, 0).map(([j]) => j)).not.toContain(3);
  });

  it("every path is legal, and none is shorter than the visibility graph's", () => {
    for (let di = 1; di < JPS_DENSITIES.length; di++)
      for (let m = 0; m < 15; m++) {
        const map = randomMap(di, m);
        const c = anyAngleCase(map);
        if (c.grid.cost === Infinity) {
          expect(c.theta.cost).toBe(Infinity);
          expect(c.best.cost).toBe(Infinity);
          continue;
        }
        for (const path of [c.smoothed.path, c.theta.path, c.best.path]) {
          expect(path[0]).toBe(map.start);
          expect(path[path.length - 1]).toBe(map.goal);
          for (let k = 1; k < path.length; k++) expect(lineOfSight(map, path[k - 1], path[k])).toBe(true);
        }
        expect(pathLength(map, c.theta.path)).toBeCloseTo(c.theta.cost, 9);
        expect(pathLength(map, c.best.path)).toBeCloseTo(c.best.cost, 9);
        expect(c.best.cost).toBeLessThanOrEqual(c.smoothed.length + 1e-9);
        expect(c.best.cost).toBeLessThanOrEqual(c.theta.cost + 1e-9);
        expect(c.smoothed.length).toBeLessThanOrEqual(c.grid.length + 1e-9);
        expect(c.best.cost).toBeGreaterThanOrEqual(euclid(map, map.start, map.goal) - 1e-9);
      }
  });

  it("on an open map all paths are the straight line", () => {
    const map = randomMap(0, 0);
    const c = anyAngleCase(map);
    const straight = euclid(map, map.start, map.goal);
    for (const L of [c.smoothed.length, c.theta.cost, c.best.cost]) expect(L).toBeCloseTo(straight, 9);
    expect(c.best.path).toEqual([map.start, map.goal]);
  });

  it("the visibility graph finds the shortest path by hand around one wall", () => {
    // S at (0,0), G at (4,0), a wall at column 2, rows 0–1: the path must go below it
    const map = parseMap(["S.#.G", "..#..", ".....", "....."]);
    const r = visibilityShortest(map);
    // through (row 2, col 1) and (row 2, col 3): √5 + 2 + √5
    expect(r.cost).toBeCloseTo(2 * Math.sqrt(5) + 2, 9);
    expect(thetaStar(map).cost).toBeGreaterThanOrEqual(r.cost - 1e-9);
  });

  it("smoothing never keeps a point it could skip", () => {
    const map = randomMap(2, 4);
    const c = anyAngleCase(map);
    const p = c.smoothed.path;
    for (let k = 0; k + 2 < p.length; k++) expect(lineOfSight(map, p[k], p[k + 2])).toBe(false);
    expect(smooth(map, [map.start], { n: 0 })).toEqual([map.start]);
  });

  it("the recorded table matches a fresh computation", () => {
    ANY_RECORDED.forEach((rec, di) => {
      const r = anyAngleRow(di);
      for (const k of Object.keys(rec) as (keyof typeof rec)[]) expect(r[k]).toBeCloseTo(rec[k], 4);
    });
  }, 120000);
});
