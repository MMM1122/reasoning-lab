import { describe, expect, it } from "vitest";
import { ACTIONS, qValue, transitions } from "@/lib/algorithms/mdp";
import { rtdp, rtdpGrid, rtdpOptimal, rtdpStates } from "@/lib/algorithms/rtdp";
import { lao, laoGrid, laoRows, laoSetGrids, LAO_INITS, LAO_NEAR, LAO_SETS } from "@/lib/algorithms/lao";
import { LAO_RECORDED } from "@/labs/mdp/LaoLab";

describe("LAO*", () => {
  it("both versions end at V*(start) with an optimal policy on their solution graph, never dropping below V*", () => {
    for (const set of LAO_SETS)
      for (const g of laoSetGrids(set, 3)) {
        const Vs = rtdpOptimal(g.m);
        const v = Vs[g.start[0]][g.start[1]];
        const cols = g.m.cols;
        for (const init of LAO_INITS)
          for (const algo of ["lao", "ilao"] as const) {
            const r = lao(g, init, algo, true);
            expect(Math.abs(r.V[g.start[0]][g.start[1]] - v)).toBeLessThan(1e-3);
            for (const x of r.startTrace) expect(x).toBeGreaterThanOrEqual(v - 1e-9);
            // the final solution graph is closed under its marked actions and contains the start
            const last = r.events[r.events.length - 1];
            expect(last.kind).toBe("converge");
            expect(last.tips).toEqual([]);
            const graph = new Map(last.graph);
            expect(graph.has(g.start[0] * cols + g.start[1])).toBe(true);
            for (const [i, a] of graph) {
              const [rr, cc] = [Math.floor(i / cols), i % cols];
              for (const o of transitions(g.m, rr, cc, a)) if (!g.m.cells[o.r][o.c].terminal) expect(graph.has(o.r * cols + o.c)).toBe(true);
              // each marked action is optimal under V* to within 1e-3
              const best = Math.max(...ACTIONS.map((b) => qValue(g.m, Vs, rr, cc, b)));
              expect(qValue(g.m, Vs, rr, cc, a)).toBeGreaterThan(best - 1e-3);
            }
            // no state is expanded twice
            expect(new Set(r.order).size).toBe(r.order.length);
          }
      }
  }, 60000);

  it("the near grids put the goal exactly LAO_NEAR moves away, and the far grids start in the corner", () => {
    for (let s = 0; s < 10; s++) {
      const near = laoGrid("near", s);
      const far = laoGrid("far", s);
      expect(far.start).toEqual([15, 0]);
      for (const g of [near, far]) {
        const goals = g.m.cells.flatMap((row, r) => row.flatMap((c, col) => (c.terminal && c.reward > 0 ? [[r, col]] : [])));
        const pits = g.m.cells.flat().filter((c) => c.terminal && c.reward < 0);
        expect(goals).toHaveLength(1);
        expect(pits).toHaveLength(1);
        // breadth-first distance from the start through non-terminal cells
        const d = new Map([[`${g.start}`, 0]]);
        const q = [g.start];
        for (let k = 0; k < q.length; k++) {
          const [r, c] = q[k];
          if (g.m.cells[r][c].terminal) continue;
          for (const [dr, dc] of [[-1, 0], [0, 1], [1, 0], [0, -1]]) {
            const nr = r + dr, nc = c + dc;
            if (nr >= 0 && nc >= 0 && nr < 16 && nc < 16 && !g.m.cells[nr][nc].wall && !d.has(`${nr},${nc}`)) {
              d.set(`${nr},${nc}`, d.get(`${r},${c}`)! + 1);
              q.push([nr, nc]);
            }
          }
        }
        expect(d.has(`${goals[0]}`)).toBe(true);
        if (g === near) expect(d.get(`${goals[0]}`)).toBe(LAO_NEAR);
      }
    }
  });

  it("improved LAO* backs up each visited state once per pass, and RTDP records the cell of every backup", () => {
    const g = rtdpGrid("room");
    const r = lao(g, "distance", "ilao", true);
    let prev = 0;
    for (const e of r.events) {
      if (e.kind === "pass") expect(e.backups - prev).toBe(new Set(r.cells.slice(prev, e.backups)).size);
      prev = e.backups;
    }
    expect(r.order.length).toBeLessThan(rtdpStates(g.m).length);
    const run = rtdp(g, "distance", 1, 20);
    expect(run.cells).toHaveLength(run.trials[run.trials.length - 1].backups);
    expect(run.startTrace).toHaveLength(run.cells.length + 1);
  });

  it("the recorded table is recomputed exactly, and the page's claims hold", () => {
    expect(laoRows()).toEqual(LAO_RECORDED);
    const at = (s: string, i: string, m: string) => LAO_RECORDED.find((r) => r.set === s && r.init === i && r.method === m)!;
    for (const r of LAO_RECORDED) {
      expect(r.settled).toBe(r.runs);
      expect(r.finalError).toBeLessThanOrEqual(0.0001);
    }
    for (const s of ["room", "near"]) expect(at(s, "distance", "ilao").settle).toBeLessThan(at(s, "distance", "vi").settle / 8);
    expect(at("far", "distance", "ilao").touched / at("far", "distance", "ilao").states).toBeGreaterThan(0.9);
    const ratios = LAO_SETS.map((s) => at(s, "distance", "lao").settle / at(s, "distance", "ilao").settle);
    expect(Math.min(...ratios)).toBeGreaterThan(3);
    expect(Math.max(...ratios)).toBeLessThan(42);
    expect(LAO_SETS.filter((s) => ["vi", "rtdp", "ilao"].every((m) => at(s, "distance", "lao").touched <= at(s, "distance", m).touched)).length).toBe(2);
    for (const s of LAO_SETS) {
      const loose = ["vi", "rtdp", "lao", "ilao"].map((m) => at(s, "loose", m));
      expect(loose.reduce((x, y) => (y.settle < x.settle ? y : x)).method).toBe("vi");
      for (const c of loose) expect(c.touched / c.states).toBeGreaterThan(0.97);
    }
    const looseRatios = LAO_SETS.map((s) => at(s, "loose", "lao").settle / at(s, "loose", "vi").settle);
    expect(Math.min(...looseRatios)).toBeGreaterThan(7);
    expect(Math.max(...looseRatios)).toBeLessThan(18.5);
  }, 300000);
});
