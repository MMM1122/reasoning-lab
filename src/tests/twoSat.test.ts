import { describe, expect, it } from "vitest";
import { satisfies, type Clause } from "@/lib/algorithms/sat";
import { mulberry32 } from "@/lib/random/rng";
import { implicationGraph, implicationPath, litNode, nodeLit, parseTwoCnf, random2Sat, solveTwoSat, tarjan, twoSatRow, TWOSAT_RATIOS } from "@/lib/algorithms/twoSat";
import { TWOSAT_PRESETS, TWOSAT_RECORDED } from "@/labs/logic/TwoSatLab";

function models(n: number, clauses: Clause[]): boolean[][] {
  const out: boolean[][] = [];
  for (let k = 0; k < 1 << n; k++) {
    const m = [false, ...Array.from({ length: n }, (_, i) => ((k >> i) & 1) === 1)];
    if (satisfies(m, clauses)) out.push(m);
  }
  return out;
}

/** reachability by brute force, for checking the components */
function reach(adj: number[][], a: number): Set<number> {
  const seen = new Set([a]);
  const st = [a];
  while (st.length) for (const w of adj[st.pop()!]) if (!seen.has(w)) (seen.add(w), st.push(w));
  return seen;
}

function smallRandom(seed: number): { n: number; clauses: Clause[] } {
  const rng = mulberry32(seed);
  const n = 1 + Math.floor(rng() * 7);
  const m = Math.floor(rng() * 3 * n) + 1;
  const clauses: Clause[] = Array.from({ length: m }, () => {
    const a = (1 + Math.floor(rng() * n)) * (rng() < 0.5 ? -1 : 1);
    if (rng() < 0.15) return [a];
    const b = (1 + Math.floor(rng() * n)) * (rng() < 0.5 ? -1 : 1);
    return [a, b];
  });
  return { n, clauses };
}

describe("2-SAT through the implication graph", () => {
  it("numbers literals and their negations as neighbouring nodes", () => {
    for (let v = 1; v <= 6; v++) {
      expect(nodeLit(litNode(v))).toBe(v);
      expect(nodeLit(litNode(-v))).toBe(-v);
      expect(litNode(-v)).toBe(litNode(v) + 1);
    }
  });

  it("each clause (x ∨ y) adds ¬x → y and ¬y → x", () => {
    const adj = implicationGraph(2, [[1, -2]]);
    expect(adj[litNode(-1)]).toEqual([litNode(-2)]);
    expect(adj[litNode(2)]).toEqual([litNode(1)]);
    expect(adj[litNode(1)]).toEqual([]);
    // a unit clause x adds the single arrow ¬x → x
    expect(implicationGraph(1, [[1]])[litNode(-1)]).toEqual([litNode(1)]);
  });

  it("Tarjan's components are exactly the mutual-reachability classes, numbered in reverse topological order", () => {
    for (let s = 1; s <= 200; s++) {
      const { n, clauses } = smallRandom(500 + s);
      const adj = implicationGraph(n, clauses);
      const { comp, components } = tarjan(adj);
      const R = adj.map((_, i) => reach(adj, i));
      for (let i = 0; i < adj.length; i++)
        for (let j = 0; j < adj.length; j++) {
          expect(comp[i] === comp[j]).toBe(R[i].has(j) && R[j].has(i));
          // an arrow never points to a component finished later
          if (adj[i].includes(j)) expect(comp[j]).toBeLessThanOrEqual(comp[i]);
        }
      expect(components.flat().sort((a, b) => a - b)).toEqual(adj.map((_, i) => i));
    }
  });

  it("agrees with brute force on 400 small formulas, with a valid model or a valid certificate", () => {
    let unsat = 0;
    for (let s = 1; s <= 400; s++) {
      const { n, clauses } = smallRandom(s);
      const all = models(n, clauses);
      const r = solveTwoSat(n, clauses);
      expect(r.sat).toBe(all.length > 0);
      if (r.sat) {
        expect(satisfies(r.model!, clauses)).toBe(true);
        // forced literals are exactly those false in every model
        const falseEverywhere: number[] = [];
        for (let v = 1; v <= n; v++) for (const l of [v, -v]) if (all.every((m) => (l > 0 ? !m[v] : m[v]))) falseEverywhere.push(l);
        expect(r.forced).toEqual(falseEverywhere);
      } else {
        unsat++;
        const { v, toNeg, toPos } = r.witness!;
        expect([toNeg[0], toNeg[toNeg.length - 1], toPos[0], toPos[toPos.length - 1]]).toEqual([v, -v, -v, v]);
        for (const path of [toNeg, toPos]) for (let k = 0; k + 1 < path.length; k++) expect(r.adj[litNode(path[k])]).toContain(litNode(path[k + 1]));
      }
      // one visit per node plus one scan per arrow
      expect(r.scc.work).toBe(2 * n + r.adj.reduce((t, a) => t + a.length, 0));
    }
    expect(unsat).toBeGreaterThan(50);
  });

  it("finds shortest implication paths", () => {
    const adj = implicationGraph(3, [[-1, 2], [-2, 3], [-1, 3]]);
    expect(implicationPath(adj, litNode(1), litNode(3))).toEqual([1, 3]);
    expect(implicationPath(adj, litNode(3), litNode(1))).toBeNull();
  });

  it("parses the presets and gives the answers the lab describes", () => {
    const res = Object.fromEntries(
      TWOSAT_PRESETS.map((p) => {
        const q = parseTwoCnf(p.text);
        if ("error" in q) throw new Error(q.error);
        return [p.key, { names: q.names, r: solveTwoSat(q.names.length, q.clauses) }];
      }),
    );
    expect(res.chain.r.sat).toBe(true);
    expect(res.chain.r.model![1]).toBe(false);
    expect(res.chain.r.forced).toContain(1);
    expect(res.cycle.r.sat).toBe(false);
    expect(res.loop.r.sat).toBe(false);
    expect(res.loop.names[res.loop.r.witness!.v - 1]).toBe("x");
    expect(res.schedule.r.sat).toBe(true);
    expect(parseTwoCnf("a ∨ b ∨ c")).toEqual({ error: "a ∨ b ∨ c" });
    expect(parseTwoCnf("a | -b\n!a, c")).toEqual({ names: ["a", "b", "c"], clauses: [[1, -2], [-1, 3]] });
    expect(() => solveTwoSat(3, [[1, 2, 3]])).toThrow();
  });

  it("random formulas use two distinct variables per clause", () => {
    for (const c of random2Sat(10, 200, 7)) {
      expect(c).toHaveLength(2);
      expect(Math.abs(c[0])).not.toBe(Math.abs(c[1]));
    }
  });

  it("the recorded table against DPLL is what the code computes", () => {
    expect(TWOSAT_RATIOS.map((r) => {
      const x = twoSatRow(r);
      return [x.ratio, x.clauses, x.satisfiable, x.work, x.dpllDecisions, x.dpllMaxDecisions, x.dpllPropagations, x.agree];
    })).toEqual(TWOSAT_RECORDED);
  }, 120000);
});
