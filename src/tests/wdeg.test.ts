import { describe, expect, it } from "vitest";
import { neighbours, pickVariable, randomWdegCsp, wdegInstance, wdegRows, wdegSearch, WDEG_HEURISTICS, WDEG_M } from "@/lib/algorithms/wdeg";
import { queensCsp, violatedList } from "@/lib/algorithms/breakout";
import { WDEG_RECORDED } from "@/labs/constraints/WdegLab";

describe("dom/wdeg variable ordering", () => {
  it("picks by domain size over degree or weight, with infinite ratios last and ties to the lower variable", () => {
    const csp = { name: "t", n: 4, size: 3, pairs: [[0, 1], [0, 2], [1, 3], [2, 3]] as [number, number][], violated: () => false };
    const nb = neighbours(csp);
    const dom = [[0, 1, 2], [0, 1], [0, 1, 2], [0, 1]];
    const w = [1, 4, 1, 3];
    expect(pickVariable("lex", dom, [-1, -1, -1, -1], nb, w)).toBe(0);
    expect(pickVariable("dom", dom, [-1, -1, -1, -1], nb, w)).toBe(1);
    expect(pickVariable("domwdeg", dom, [-1, -1, -1, -1], nb, w)).toBe(2);
    // with A assigned, C's weight to unassigned variables drops to 3: C 3/3 = 1, B 2/1 = 2, D 2/4 = 0.5
    expect(pickVariable("domwdeg", dom, [0, -1, -1, -1], nb, w)).toBe(3);
    // with B and C assigned, A and D have no constraint to an unassigned variable: both infinite, smaller domain wins
    expect(pickVariable("domdeg", dom, [-1, 0, 0, -1], nb, w)).toBe(3);
  });

  it("finds valid solutions on planted instances and proves core instances unsatisfiable", () => {
    for (let s = 0; s < 5; s++) {
      const inst = randomWdegCsp(12, 4, 30, 6, 7000 + s, false);
      expect(inst.csp.pairs.length).toBe(30);
      for (const h of WDEG_HEURISTICS) {
        const r = wdegSearch(inst.csp, h, 1e6);
        expect(r.finished).toBe(true);
        expect(violatedList(inst.csp, r.solution!)).toEqual([]);
      }
      const core = randomWdegCsp(12, 4, 30, 6, 7000 + s, true);
      expect(core.core.length).toBe(3);
      expect(core.csp.n).toBe(15);
      // the core variables take part only in their three order constraints
      expect(core.csp.pairs.filter(([i, j]) => core.core.includes(i) || core.core.includes(j)).length).toBe(3);
      for (const h of WDEG_HEURISTICS) {
        const r = wdegSearch(core.csp, h, 1e6);
        expect(r.finished).toBe(true);
        expect(r.solution).toBeNull();
      }
    }
    const q = wdegSearch(queensCsp(8), "dom", 1e6);
    expect(violatedList(queensCsp(8), q.solution!)).toEqual([]);
  });

  it("raises a weight by one for every wipeout and stops exactly at the budget", () => {
    const inst = wdegInstance("core", 0);
    for (const h of WDEG_HEURISTICS) {
      const r = wdegSearch(inst.csp, h, 5000);
      expect(r.weights.reduce((a, b) => a + b, 0) - inst.csp.pairs.length).toBe(r.wipeouts);
      expect(r.nodes).toBeLessThanOrEqual(5000);
    }
    const part = wdegSearch(inst.csp, "domwdeg", 100, true);
    expect(part.nodes).toBe(100);
    expect(part.finished).toBe(false);
    expect(part.picks!.length).toBe(100);
    expect(part.next).toBeGreaterThanOrEqual(0);
    expect(part.assignment![part.next!]).toBe(-1);
    expect(wdegInstance("random", 0).csp.pairs.length).toBe(WDEG_M);
  });

  it("recomputes the recorded table and the page's claims", () => {
    const rows = wdegRows();
    expect(rows).toEqual(WDEG_RECORDED);
    const r = (p: string, h: string) => rows.find((x) => x.problem === p && x.heuristic === h)!;
    expect(r("core", "domwdeg").finished).toBe(30);
    expect(r("core", "domwdeg").median / r("core", "domdeg").median).toBeLessThan(0.2);
    expect(r("core", "dom").finished).toBeLessThan(15);
    expect(r("core", "dom").coreDepth!).toBeGreaterThan(r("core", "domdeg").coreDepth!);
    expect(r("core", "domdeg").coreDepth!).toBeGreaterThan(r("core", "domwdeg").coreDepth!);
    expect(r("random", "domwdeg").median).toBeGreaterThan(r("random", "domdeg").median);
    expect(r("queens60", "domwdeg").median).toBeGreaterThan(r("queens60", "dom").median);
    for (const p of ["random", "core", "queens30", "queens60"]) expect(r(p, "lex").finished * 2).toBeLessThan(r(p, "lex").seeds);
  }, 60000);
});
