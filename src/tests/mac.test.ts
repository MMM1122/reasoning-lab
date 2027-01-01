import { describe, expect, it } from "vitest";
import { lookaheadDomains, macRows, macSearch, LOOKAHEADS } from "@/lib/algorithms/mac";
import { randomWdegCsp, wdegInstance, wdegSearch, neighbours } from "@/lib/algorithms/wdeg";
import { queensCsp, violatedList, type BinaryCsp } from "@/lib/algorithms/breakout";
import { MAC_RECORDED } from "@/labs/constraints/MacLab";

/** every value of every unassigned variable has a support in every unassigned neighbour */
function arcConsistent(csp: BinaryCsp, dom: number[][], assignment: number[]) {
  const nb = neighbours(csp);
  for (let w = 0; w < csp.n; w++) {
    if (assignment[w] >= 0) continue;
    for (const e of nb[w]) {
      if (assignment[e.u] >= 0) continue;
      for (const y of dom[w]) if (!dom[e.u].some((z) => (e.first ? !csp.violated(e.c, y, z) : !csp.violated(e.c, z, y)))) return false;
    }
  }
  return true;
}

describe("maintaining arc consistency", () => {
  it("finds valid solutions and proves unsatisfiable cores, with every look-ahead and ordering", () => {
    for (let s = 0; s < 4; s++) {
      for (const core of [false, true, "pigeon"] as const) {
        const inst = randomWdegCsp(10, 4, 22, 5, 9000 + s, core);
        for (const look of LOOKAHEADS)
          for (const h of ["domdeg", "domwdeg", "lex"] as const) {
            const r = macSearch(inst.csp, look, h, 1e6);
            expect(r.finished).toBe(true);
            if (core) expect(r.solution).toBeNull();
            else expect(violatedList(inst.csp, r.solution!)).toEqual([]);
          }
      }
    }
    expect(violatedList(queensCsp(10), macSearch(queensCsp(10), "mac", "domdeg", 1e6).solution!)).toEqual([]);
  });

  it("with a fixed order, stronger propagation never visits more nodes, and forward checking matches the weighting lab", () => {
    for (let s = 0; s < 6; s++) {
      const csp = randomWdegCsp(16, 5, 40, 9, 9500 + s, s % 2 ? "pigeon" : false).csp;
      const [none, fc, mac] = LOOKAHEADS.map((l) => macSearch(csp, l, "lex", 1e6).nodes);
      expect(mac).toBeLessThanOrEqual(fc);
      expect(fc).toBeLessThanOrEqual(none);
    }
    for (const p of ["random", "core"]) for (let s = 0; s < 3; s++) for (const h of ["domdeg", "domwdeg"] as const) {
      const csp = wdegInstance(p, s).csp;
      expect(macSearch(csp, "fc", h, 100000).nodes).toBe(wdegSearch(csp, h, 100000).nodes);
    }
  });

  it("leaves arc-consistent domains that keep every solution, and forward checking leaves a superset", () => {
    const inst = wdegInstance("pigeon", 1);
    for (const k of [5, 40, 200]) {
      const at = macSearch(inst.csp, "fc", "domwdeg", k, true);
      const la = lookaheadDomains(inst.csp, at.assignment!);
      if (!la.fc || !la.mac) continue;
      expect(arcConsistent(inst.csp, la.mac, at.assignment!)).toBe(true);
      la.mac.forEach((d, x) => d.forEach((v) => expect(la.fc![x]).toContain(v)));
      expect(la.macChecks).toBeGreaterThan(la.fcChecks);
    }
    // a solution of a satisfiable instance survives arc consistency under part of itself
    const sat = randomWdegCsp(12, 4, 30, 6, 7001, false);
    const r = macSearch(sat.csp, "fc", "domdeg", 1e6);
    const part = r.solution!.map((v, x) => (x < 4 ? v : -1));
    const la = lookaheadDomains(sat.csp, part);
    r.solution!.forEach((v, x) => expect(la.mac![x]).toContain(v));
    // the order core is refuted by arc consistency before any node
    expect(macSearch(wdegInstance("core", 0).csp, "mac", "domwdeg", 1e5).nodes).toBe(0);
  });

  it("recomputes the recorded table and the page's claims", () => {
    const rows = macRows();
    expect(rows).toEqual(MAC_RECORDED);
    const r = (p: string, l: string, h: string) => rows.find((x) => x.problem === p && x.look === l && x.heuristic === h)!;
    for (const p of ["random", "core", "pigeon", "queens30", "queens60"]) {
      expect(r(p, "none", "domwdeg").finished).toBe(0);
      const ps = rows.filter((x) => x.problem === p);
      expect(Math.min(...ps.map((x) => x.nodes))).toBe(Math.min(r(p, "mac", "domdeg").nodes, r(p, "mac", "domwdeg").nodes));
    }
    expect(r("core", "mac", "domwdeg").nodes).toBe(0);
    const ratio = r("pigeon", "mac", "domwdeg").checks / r("pigeon", "fc", "domwdeg").checks;
    expect(ratio).toBeGreaterThan(1.25);
    expect(ratio).toBeLessThanOrEqual(3);
    expect(r("pigeon", "mac", "domdeg").checks).toBeLessThan(r("pigeon", "fc", "domdeg").checks);
    expect(r("random", "mac", "domdeg").checks).toBeGreaterThan(r("random", "fc", "domdeg").checks);
    expect(r("queens60", "mac", "domdeg").checks).toBeGreaterThan(10 * r("queens60", "fc", "domdeg").checks);
  }, 60000);
});
