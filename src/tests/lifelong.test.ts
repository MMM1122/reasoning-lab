import { describe, expect, it } from "vitest";
import { fixedGoals, lifelong, lifelongInstance, lifelongRows, LIFELONG_STEPS } from "@/lib/algorithms/lifelong";
import { bfsFrom, conflicts } from "@/lib/algorithms/mapf";
import { parseMap } from "@/lib/algorithms/jps";
import { LIFELONG_RECORDED } from "@/labs/search/LifelongLab";

describe("lifelong multi-agent pathfinding", () => {
  it("adding an agent keeps the map, the other agents' starts and their goal streams", () => {
    for (const di of [0, 3])
      for (const s of [0, 7]) {
        const a = lifelongInstance(di, 8, s);
        const b = lifelongInstance(di, 12, s);
        expect(Array.from(b.map.blocked)).toEqual(Array.from(a.map.blocked));
        expect(b.starts.slice(0, 8)).toEqual(a.starts);
        for (let i = 0; i < 8; i++) for (let n = 0; n < 30; n++) expect(b.goal(i, n)).toBe(a.goal(i, n));
        // every goal differs from the cell before it and lies in the starts' region
        for (let i = 0; i < 12; i++) {
          const d = bfsFrom(b.map, b.starts[i]);
          for (let n = 0; n < 30; n++) {
            expect(b.goal(i, n)).not.toBe(n ? b.goal(i, n - 1) : b.starts[i]);
            expect(d[b.goal(i, n)]).toBeGreaterThanOrEqual(0);
          }
        }
      }
    expect(() => fixedGoals(parseMap(["..."]), [0], [[1, 1]])).toThrow();
  });

  it("runs are collision-free and every counted arrival is a real one", () => {
    for (const di of [0, 2, 3])
      for (const k of [4, 12, 20])
        for (const s of [0, 1, 2]) {
          const inst = lifelongInstance(di, k, s);
          for (const rotate of [false, true]) {
            const r = lifelong(inst, 4, LIFELONG_STEPS, rotate);
            expect(conflicts(r.paths)).toEqual([]);
            r.arrivals.forEach((times, i) => times.forEach((x, n) => expect(r.paths[i][x]).toBe(inst.goal(i, n))));
            expect(r.delivered).toBe(r.arrivals.flat().length);
            expect(r.paths[0].length - 1).toBe(r.stopped ?? LIFELONG_STEPS);
          }
        }
  }, 120000);

  it("a lone agent re-planning every step walks shortest paths; a longer interval makes it idle after arriving", () => {
    const inst = lifelongInstance(0, 1, 3);
    const r = lifelong(inst, 2);
    let prev = inst.starts[0];
    let t = 0;
    r.arrivals[0].forEach((x, n) => {
      const g = inst.goal(0, n);
      expect(x - t).toBe(bfsFrom(inst.map, g)[prev]);
      prev = g;
      t = x;
    });
    expect(lifelong(inst, 8).delivered).toBeLessThan(r.delivered);
  });

  it("the corridor: one agent reaches 19 goals, two reach none", () => {
    const map = parseMap(["....", "#.##"]);
    for (const [W, solo] of [[2, 19], [4, 10], [8, 5]]) {
      expect(lifelong(fixedGoals(map, [0], [[5, 1]]), W, 20).delivered).toBe(solo);
      const both = lifelong(fixedGoals(map, [0, 5], [[5, 1], [0, 5]]), W, 20);
      expect([both.delivered, both.stopped, both.rounds[0].order]).toEqual([0, 0, [1, 0]]);
    }
  });

  it("the recorded throughput table", () => {
    const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
    const rows = [0, 1, 2, 3].flatMap((di) => lifelongRows(di));
    expect(rows.map((r) => ({ ...r, throughput: r4(r.throughput) }))).toEqual(LIFELONG_RECORDED);
  }, 300000);
});
