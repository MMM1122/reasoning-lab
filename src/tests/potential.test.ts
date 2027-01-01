import { describe, expect, it } from "vitest";
import { eesGrid, eesSearch, estimates, neighbours, EES_DOMAINS } from "@/lib/algorithms/ees";
import { costToGo, errorSpread, ptsOptimal, ptsPick, ptsRows, ptsSearch, ptsSpread, PTS_ALGOS, PTS_FACTORS } from "@/lib/algorithms/potential";
import { PTS_RECORDED, PTS_SPREAD } from "@/labs/search/PtsLab";

describe("potential search", () => {
  it("the optimal cost matches A*, and costToGo is the true cost-to-go from the start", () => {
    for (const d of EES_DOMAINS)
      for (let s = 0; s < 6; s++) {
        const g = eesGrid(d, s);
        const opt = ptsOptimal(g);
        expect(opt).toBe(eesSearch(g, "wastar", 1).cost);
        expect(costToGo(g)[g.start]).toBe(opt);
        const e = errorSpread(g);
        expect(e.mean).toBeGreaterThanOrEqual(1);
      }
  });

  it("every search returns a real path within its budget, and nothing when the budget is below the optimum", () => {
    for (const d of EES_DOMAINS)
      for (let s = 0; s < 8; s++) {
        const g = eesGrid(d, s);
        const opt = ptsOptimal(g);
        for (const algo of PTS_ALGOS) {
          for (const f of [1, ...PTS_FACTORS]) {
            const C = Math.floor(f * opt);
            const r = ptsSearch(g, algo, C, true);
            expect(r.path[0]).toBe(g.start);
            expect(r.path[r.path.length - 1]).toBe(g.goal);
            let c = 0;
            for (let i = 1; i < r.path.length; i++) {
              expect(neighbours(g.size, r.path[i - 1])).toContain(r.path[i]);
              expect(g.wall[r.path[i]]).toBe(false);
              c += g.cost[r.path[i]];
            }
            expect(c).toBe(r.cost);
            expect(r.cost).toBeLessThanOrEqual(C);
            expect(r.expanded.length).toBe(r.expansions);
            expect(r.prunes.length).toBe(r.pruned);
          }
          // with a budget one below the optimum, completeness means proving that no path fits
          expect(ptsSearch(g, algo, opt - 1).cost).toBe(Infinity);
        }
      }
  });

  it("prunes only nodes that cannot fit, and ranks by (C − g)/h", () => {
    const g = eesGrid("random", 3);
    const C = Math.floor(1.1 * ptsOptimal(g));
    const r = ptsSearch(g, "pts", C, true);
    const h = costToGo(g);
    // a pruned cell was reached by a path whose g + h exceeded C; its true cost-to-go is at least h
    for (const q of r.prunes) expect(estimates(g, q.cell).h).toBeLessThanOrEqual(h[q.cell] + 1e-9);
    expect(ptsPick([{ id: 5, g: 0, h: 10 }, { id: 2, g: 5, h: 4 }], "pts", 20)).toBe(2);
    // ties on the ratio go to the smaller g, then the lower index
    expect(ptsPick([{ id: 1, g: 10, h: 5 }, { id: 0, g: 0, h: 10 }], "pts", 20)).toBe(0);
    expect(ptsPick([{ id: 4, g: 0, h: 10 }, { id: 3, g: 0, h: 10 }], "pts", 20)).toBe(3);
    expect(ptsPick([{ id: 0, g: 0, h: 10 }, { id: 1, g: 9, h: 2 }], "wastar", 100)).toBe(1);
  });

  it("the recorded table and error spread are recomputed exactly, and the page's claims hold", () => {
    expect(ptsRows()).toEqual(PTS_RECORDED);
    expect(ptsSpread()).toEqual(PTS_SPREAD);
    const at = (d: string, f: number, a: string) => PTS_RECORDED.find((r) => r.domain === d && r.factor === f && r.algo === a)!;
    const lowest = (d: string, f: number) => PTS_ALGOS.reduce((x, y) => (at(d, f, y).expansions < at(d, f, x).expansions ? y : x));
    expect(PTS_FACTORS.map((f) => lowest("random", f))).toEqual(["pts", "pts", "pts", "greedy", "greedy"]);
    expect(PTS_FACTORS.map((f) => lowest("life", f))).toEqual(["astar", "astar", "astar", "greedy", "greedy"]);
    expect(at("random", 1.1, "pts").expansions / at("random", 1.1, "astar").expansions).toBeLessThan(0.27);
    expect(at("random", 1.1, "pts").expansions / at("random", 1.1, "astar").expansions).toBeGreaterThan(0.23);
    expect(at("life", 1.1, "pts").expansions / at("life", 1.1, "astar").expansions).toBeGreaterThan(3);
    expect(at("life", 1.1, "pts").reexpanded).toBeGreaterThan(0.5);
    for (const d of EES_DOMAINS) {
      for (const f of PTS_FACTORS) {
        expect(at(d, f, "astar").expansions).toBe(at(d, 1.1, "astar").expansions);
        for (const a of PTS_ALGOS) expect(at(d, f, a).ratio).toBeLessThanOrEqual(f);
      }
      expect(at(d, 2, "wastar").expansions).toBe(at(d, 3, "wastar").expansions);
    }
    expect(PTS_SPREAD[0].cv).toBeGreaterThan(3 * PTS_SPREAD[1].cv);
  }, 120000);
});
