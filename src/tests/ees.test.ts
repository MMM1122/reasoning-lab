import { describe, expect, it } from "vitest";
import { eesGrid, eesRows, eesSearch, estimates, neighbours, pick, EES_ALGOS, EES_BOUNDS, EES_DOMAINS } from "@/lib/algorithms/ees";
import { EES_RECORDED } from "@/labs/search/EesLab";

/** Dijkstra from the start: the true cheapest cost to every cell */
function dijkstra(grid: ReturnType<typeof eesGrid>): number[] {
  const N = grid.size * grid.size;
  const d = Array(N).fill(Infinity);
  const done = Array(N).fill(false);
  d[grid.start] = 0;
  for (;;) {
    let u = -1;
    for (let i = 0; i < N; i++) if (!done[i] && d[i] < Infinity && (u === -1 || d[i] < d[u])) u = i;
    if (u === -1) return d;
    done[u] = true;
    for (const v of neighbours(grid.size, u)) if (!grid.wall[v] && d[u] + grid.cost[v] < d[v]) d[v] = d[u] + grid.cost[v];
  }
}

describe("explicit estimation search", () => {
  it("h is consistent and admissible on both cost models, and A* finds the Dijkstra cost", () => {
    for (const domain of EES_DOMAINS)
      for (let s = 0; s < 5; s++) {
        const g = eesGrid(domain, s);
        // admissible: h(u) ≤ true cost from u to the goal, via Dijkstra from the goal on the reversed costs
        const N = g.size * g.size;
        const toGoal = Array(N).fill(Infinity);
        const done = Array(N).fill(false);
        toGoal[g.goal] = 0;
        for (;;) {
          let u = -1;
          for (let i = 0; i < N; i++) if (!done[i] && toGoal[i] < Infinity && (u === -1 || toGoal[i] < toGoal[u])) u = i;
          if (u === -1) break;
          done[u] = true;
          // moving v → u costs cost[u]
          for (const v of neighbours(g.size, u)) if (!g.wall[v] && toGoal[u] + g.cost[u] < toGoal[v]) toGoal[v] = toGoal[u] + g.cost[u];
        }
        for (let u = 0; u < N; u++) {
          if (g.wall[u]) continue;
          expect(estimates(g, u).h).toBeLessThanOrEqual(toGoal[u] + 1e-9);
          for (const v of neighbours(g.size, u)) if (!g.wall[v]) expect(estimates(g, u).h).toBeLessThanOrEqual(g.cost[v] + estimates(g, v).h + 1e-9);
        }
        expect(estimates(g, g.goal)).toEqual({ h: 0, hHat: 0, dHat: 0 });
        expect(eesSearch(g, "wastar", 1).cost).toBe(dijkstra(g)[g.goal]);
      }
  });

  it("every algorithm returns a real path within its bound", () => {
    for (const domain of EES_DOMAINS)
      for (let s = 0; s < 10; s++) {
        const g = eesGrid(domain, s);
        const opt = eesSearch(g, "wastar", 1).cost;
        for (const w of EES_BOUNDS)
          for (const algo of EES_ALGOS) {
            const r = eesSearch(g, algo, w);
            expect(r.path[0]).toBe(g.start);
            expect(r.path[r.path.length - 1]).toBe(g.goal);
            let c = 0;
            for (let i = 1; i < r.path.length; i++) {
              expect(neighbours(g.size, r.path[i - 1])).toContain(r.path[i]);
              expect(g.wall[r.path[i]]).toBe(false);
              c += g.cost[r.path[i]];
            }
            expect(c).toBe(r.cost);
            expect(r.cost).toBeLessThanOrEqual(w * opt + 1e-9);
          }
      }
  });

  it("EES's three rules fire as defined, and weighted A* never re-expands", () => {
    const open = [
      { id: 0, g: 0, h: 10, hHat: 30, dHat: 10 },
      { id: 1, g: 5, h: 6, hHat: 8, dHat: 2 },
    ];
    // f = 10, 11; f̂ = 30, 13: focal by f̂ ≤ 2·13 → node 1 (d̂ 2), f̂ 13 ≤ 2·10
    expect(pick(open, "ees", 2).rule).toBe("d");
    // add node 2 (f = f̂ = 11, d̂ 5) at w = 1.2: focal (f̂ ≤ 13.2) = {1, 2}; node 1's f̂ 13 > 12, node 2's 11 ≤ 12
    expect(pick([...open, { id: 2, g: 0, h: 11, hHat: 11, dHat: 5 }], "ees", 1.2)).toEqual({ id: 2, rule: "fhat", minF: 10 });
    // neither the nearest nor the least-f̂ node is within 1.2 × min f: fall back to least f
    expect(pick(open, "ees", 1.2)).toEqual({ id: 0, rule: "f", minF: 10 });
    expect(pick([{ id: 0, g: 0, h: 10, hHat: 30, dHat: 10 }, { id: 1, g: 5, h: 6, hHat: 20, dHat: 2 }], "ees", 1.2)).toEqual({ id: 0, rule: "f", minF: 10 });
    const g = eesGrid("life", 0);
    const r = eesSearch(g, "ees", 2, true);
    for (const e of r.events) expect(["d", "fhat", "f"]).toContain(e.rule);
    for (const domain of EES_DOMAINS) expect(eesSearch(eesGrid(domain, 1), "wastar", 2).distinct).toBe(eesSearch(eesGrid(domain, 1), "wastar", 2).expansions);
    expect([r.expansions, r.cost, eesSearch(g, "wastar", 1).cost]).toEqual([43, 119, 101]);
  });

  it("the recorded table is recomputed exactly, and its claims hold", () => {
    expect(eesRows()).toEqual(EES_RECORDED);
    const at = (d: string, w: number, a: string) => EES_RECORDED.find((r) => r.domain === d && r.w === w && r.algo === a)!;
    for (const d of EES_DOMAINS)
      for (const w of EES_BOUNDS) {
        expect(at(d, w, "ees").expansions).toBeLessThan(Math.min(at(d, w, "wastar").expansions, at(d, w, "aeps").expansions));
        expect(at(d, w, "aeps").expansions).toBeGreaterThan(at(d, w, "wastar").expansions);
        for (const a of EES_ALGOS) expect(at(d, w, a).worst).toBeLessThanOrEqual(w);
        if (d === "life") expect(at(d, w, "ees").ratio).toBeLessThan(at(d, w, "wastar").ratio);
        expect(at(d, w, "wastar").reexpanded).toBe(0);
      }
    expect(Math.max(...EES_BOUNDS.map((w) => at("random", w, "wastar").worst))).toBeCloseTo(1.032, 3);
    expect(Math.max(...EES_BOUNDS.map((w) => at("random", w, "ees").worst))).toBeCloseTo(1.309, 3);
    expect(at("random", 3, "aeps").expansions).toBeGreaterThan(at("random", 3, "aeps").astar);
    for (const d of EES_DOMAINS) {
      expect(1 - at(d, 1.2, "ees").expansions / at(d, 1.2, "wastar").expansions).toBeGreaterThan(0.18);
      expect(1 - at(d, 1.2, "ees").expansions / at(d, 1.2, "wastar").expansions).toBeLessThan(0.23);
      expect(1 - at(d, 3, "ees").expansions / at(d, 3, "wastar").expansions).toBeGreaterThan(0.39);
      expect(1 - at(d, 3, "ees").expansions / at(d, 3, "wastar").expansions).toBeLessThan(0.59);
    }
  }, 120000);
});
