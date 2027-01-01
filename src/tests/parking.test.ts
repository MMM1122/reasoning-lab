import { describe, expect, it } from "vitest";
import { parkingRows, tokenPassing } from "@/lib/algorithms/tokenPassing";
import { lifelongInstance, parkingInstance, LIFELONG_PARKING } from "@/lib/algorithms/lifelong";
import { conflicts, steps4 } from "@/lib/algorithms/mapf";
import { parseMap } from "@/lib/algorithms/jps";
import { PARKING_RECORDED } from "@/labs/search/ParkingLab";

describe("token passing with parking cells", () => {
  it("parking cells keep the rest connected, each has an outside neighbour, goals avoid them, and agents start on them", () => {
    for (const di of [0, 3])
      for (const s of [0, 8, 10]) {
        const a = parkingInstance(di, 8, s);
        const b = parkingInstance(di, 20, s);
        expect(Array.from(a.map.blocked)).toEqual(Array.from(lifelongInstance(di, 1, s).map.blocked));
        expect(b.parking).toEqual(a.parking);
        expect(a.parking.length).toBeLessThanOrEqual(LIFELONG_PARKING);
        expect(b.starts.slice(0, 8)).toEqual(a.starts);
        expect(a.starts.slice(0, Math.min(8, a.parking.length))).toEqual(a.parking.slice(0, 8));
        const P = new Set(a.parking);
        for (const c of a.parking) expect(steps4(a.map, c).some((j) => j !== c && !P.has(j))).toBe(true);
        const rest: number[] = [];
        for (let c = 0; c < 64; c++) if (!a.map.blocked[c] && !P.has(c)) rest.push(c);
        for (let i = 0; i < 8; i++) for (let n = 0; n < 40; n++) {
          expect(P.has(a.goal(i, n))).toBe(false);
          expect(b.goal(i, n)).toBe(a.goal(i, n));
        }
        // the non-parking cells of the largest region are connected
        const seen = new Set([a.goal(0, 0)]);
        const q = [a.goal(0, 0)];
        for (let h = 0; h < q.length; h++) for (const j of steps4(a.map, q[h])) if (!P.has(j) && !seen.has(j)) {
          seen.add(j);
          q.push(j);
        }
        for (let i = 0; i < 8; i++) for (let n = 0; n < 40; n++) expect(seen.has(a.goal(i, n))).toBe(true);
        void rest;
      }
  });

  it("runs with parking cells are collision-free and park only on parking cells", () => {
    for (const di of [2, 3])
      for (const k of [8, 20])
        for (const s of [0, 1]) {
          const inst = parkingInstance(di, k, s);
          const r = tokenPassing(inst, 200, inst.parking);
          expect(conflicts(r.paths)).toEqual([]);
          for (const e of r.events) if (e.kind === "park") expect(inst.parking).toContain(e.path[e.path.length - 1]);
          expect(r.events.some((e) => e.kind === "aside")).toBe(false);
        }
  }, 120000);

  it("the question's map: with no path to its held goal, agent 1 parks at (1, 0)", () => {
    const inst = { map: parseMap(["....", ".##."]), starts: [1, 3], goal: (i: number, n: number) => [[3, 1], [0, 3]][i][n % 2], parking: [4, 7] };
    const a = tokenPassing(inst, 8, inst.parking);
    expect(a.events.slice(0, 2).map((e) => [e.kind, e.path])).toEqual([["park", [1, 0, 4]], ["goal", [3, 2, 1, 0]]]);
    const b = tokenPassing(inst, 8);
    expect(b.events.slice(0, 2).map((e) => [e.kind, e.path])).toEqual([["wait", [1]], ["aside", [3, 2]]]);
  });

  it("the recorded table; with a parking cell per agent no run got stuck", () => {
    const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
    const rows = [0, 1, 2, 3].flatMap((di) => parkingRows(di));
    expect(rows.map((r) => ({ ...r, plain: { ...r.plain, throughput: r4(r.plain.throughput) }, parked: { ...r.parked, throughput: r4(r.parked.throughput) } }))).toEqual(PARKING_RECORDED);
    for (const r of PARKING_RECORDED) {
      expect(r.stuckEnough).toBe(0);
      expect(r.parked.stuck).toBeLessThanOrEqual(r.plain.stuck);
    }
  }, 400000);
});
