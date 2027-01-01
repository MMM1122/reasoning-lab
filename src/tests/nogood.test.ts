import { describe, expect, it } from "vitest";
import { nogoodRows, nogoodSearch, NG_CONFIGS } from "@/lib/algorithms/nogood";
import { macSearch } from "@/lib/algorithms/mac";
import { randomWdegCsp, wdegInstance } from "@/lib/algorithms/wdeg";
import { violatedList, type BinaryCsp } from "@/lib/algorithms/breakout";
import { NG_RECORDED } from "@/labs/constraints/NogoodLab";

/** true when no complete assignment agreeing with the nogood satisfies every constraint (exhaustive search, checking each constraint once both ends are set) */
function isNogood(csp: BinaryCsp, vars: number[], vals: number[]) {
  const a = Array(csp.n).fill(-1);
  const byLater: number[][] = Array.from({ length: csp.n }, () => []);
  csp.pairs.forEach(([i, j], c) => byLater[Math.max(i, j)].push(c));
  const rec = (i: number): boolean => {
    if (i === csp.n) return true;
    const k = vars.indexOf(i);
    for (let v = 0; v < csp.size; v++) {
      if (k >= 0 && v !== vals[k]) continue;
      a[i] = v;
      if (byLater[i].every((c) => !csp.violated(c, a[csp.pairs[c][0]], a[csp.pairs[c][1]])) && rec(i + 1)) return true;
    }
    a[i] = -1;
    return false;
  };
  return !rec(0);
}

describe("nogood recording", () => {
  it("every learned nogood really has no solution extending it, and answers match plain forward checking", () => {
    let checked = 0;
    for (let s = 0; s < 6; s++) {
      for (const core of [false, true, "pigeon"] as const) {
        const csp = randomWdegCsp(8, 3, 14, 3, 12000 + s, core).csp;
        const plain = nogoodSearch(csp, 0, 1e6, false, false);
        for (const c of NG_CONFIGS) {
          const r = nogoodSearch(csp, c.limit, 1e6, true, c.stopOnEmpty);
          expect(r.finished).toBe(true);
          expect(r.solution === null).toBe(plain.solution === null);
          if (r.solution) expect(violatedList(csp, r.solution)).toEqual([]);
          for (const g of r.learned!) {
            expect(g.vars.length).toBeLessThanOrEqual(c.limit);
            expect(isNogood(csp, g.vars, g.vals)).toBe(true);
            checked++;
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(50);
  });

  it("without learning it is the arc-consistency lab's forward checking, and larger limits store more", () => {
    for (const p of ["random", "pigeon"]) for (let s = 0; s < 3; s++) {
      const csp = wdegInstance(p, s).csp;
      const plain = nogoodSearch(csp, 0, 100000, false, false);
      const fc = macSearch(csp, "fc", "domdeg", 100000);
      expect([plain.nodes, plain.checks]).toEqual([fc.nodes, fc.checks]);
      expect(plain.stored + plain.ngChecks).toBe(0);
      const stored = [1, 2, 4, 8, Infinity].map((k) => nogoodSearch(csp, k, 100000).stored);
      for (let i = 1; i < stored.length; i++) expect(stored[i]).toBeGreaterThanOrEqual(stored[i - 1]);
    }
  });

  it("stops at an empty conflict set only when asked, and only on unsatisfiable problems", () => {
    const core = wdegInstance("pigeon", 0).csp;
    const a = nogoodSearch(core, 0, 100000, false, true);
    const b = nogoodSearch(core, 0, 100000, false, false);
    expect(a.emptyStop).toBe(true);
    expect(b.emptyStop).toBe(false);
    expect(a.solution).toBeNull();
    expect(a.nodes).toBeLessThan(b.nodes);
    for (let s = 0; s < 5; s++) expect(nogoodSearch(wdegInstance("random", s).csp, Infinity, 100000).emptyStop).toBe(false);
  });

  it("recomputes the recorded table and the page's claims", () => {
    const rows = nogoodRows();
    expect(rows).toEqual(NG_RECORDED);
    const r = (p: string, c: string) => rows.find((x) => x.problem === p && x.config === c)!;
    for (const p of ["random", "core", "pigeon"]) {
      const best = Math.min(...rows.filter((x) => x.problem === p).map((x) => x.total));
      expect(r(p, "size4").total).toBe(best);
      expect(r(p, "all").nodes).toBeLessThanOrEqual(r(p, "empty").nodes);
    }
    for (const p of ["core", "pigeon"]) {
      expect(r(p, "empty").nodes * 5).toBeLessThan(r(p, "fc").nodes);
      expect(r(p, "all").total).toBeGreaterThan(r(p, "empty").total);
    }
    expect(r("pigeon", "all").total / r("pigeon", "empty").total).toBeGreaterThan(1.1);
    expect(r("random", "empty").nodes).toBe(r("random", "fc").nodes);
  }, 60000);
});
