import { describe, expect, it } from "vitest";
import { decompose, findSupport, gac, gacProblem, gacRow, GAC_PROBLEMS, naryCount, SUDOKU_GIVENS, type NaryConstraint, type NaryCsp, type NDomains } from "@/lib/algorithms/gac";
import { mulberry32 } from "@/lib/random/rng";
import { GAC_RECORDED } from "@/labs/constraints/GacLab";

const holds = (c: NaryConstraint, vals: number[]) => (c.kind === "sum" || new Set(vals).size === vals.length) && (c.kind === "alldiff" || vals.reduce((t, v) => t + v, 0) === c.target);

/** every tuple of the scope from D */
function tuples(c: NaryConstraint, D: NDomains): number[][] {
  let out: number[][] = [[]];
  for (const v of c.scope) out = out.flatMap((t) => D[v].map((a) => [...t, a]));
  return out;
}

/** GAC by brute force: drop unsupported values until nothing changes */
function naiveGac(csp: NaryCsp): NDomains | null {
  const D: NDomains = Object.fromEntries(Object.entries(csp.domains).map(([k, v]) => [k, v.slice()]));
  for (let changed = true; changed; ) {
    changed = false;
    for (const c of csp.constraints) {
      const ok = tuples(c, D).filter((t) => holds(c, t));
      c.scope.forEach((v, i) => {
        const keep = D[v].filter((a) => ok.some((t) => t[i] === a));
        if (keep.length < D[v].length) (D[v] = keep), (changed = true);
      });
      if (c.scope.some((v) => !D[v].length)) return null;
    }
  }
  return D;
}

function solutions(csp: NaryCsp): Record<string, number>[] {
  const out: Record<string, number>[] = [];
  const asg: Record<string, number> = {};
  const dfs = (i: number) => {
    if (i === csp.variables.length) return void out.push({ ...asg });
    const x = csp.variables[i];
    for (const a of csp.domains[x]) {
      asg[x] = a;
      if (csp.constraints.every((c) => c.scope.some((v) => !(v in asg)) || holds(c, c.scope.map((v) => asg[v])))) dfs(i + 1);
      delete asg[x];
    }
  };
  dfs(0);
  return out;
}

function randomNary(seed: number): NaryCsp {
  const rng = mulberry32(seed);
  const vars = ["P", "Q", "R", "S", "T"];
  const domains = Object.fromEntries(vars.map((v) => [v, [1, 2, 3, 4].filter(() => rng() < 0.75)])) as NDomains;
  for (const v of vars) if (!domains[v].length) domains[v] = [1 + Math.floor(rng() * 4)];
  const constraints: NaryConstraint[] = Array.from({ length: 1 + Math.floor(rng() * 3) }, (_, k) => {
    const scope = vars.filter(() => rng() < 0.6);
    while (scope.length < 2) scope.push(vars.find((v) => !scope.includes(v))!);
    const kind = (["alldiff", "sum", "sumDiff"] as const)[Math.floor(rng() * 3)];
    return { id: `c${k}`, scope, kind, target: kind === "alldiff" ? undefined : scope.length + Math.floor(rng() * 2 * scope.length), label: "" };
  });
  return { variables: vars, domains, constraints };
}

const sorted = (d: NDomains | null) => (d ? JSON.stringify(Object.fromEntries(Object.keys(d).sort().map((k) => [k, d[k].slice().sort((a, b) => a - b)]))) : "wipeout");

describe("generalised arc consistency", () => {
  it("finds supports and refuses values that have none", () => {
    const c: NaryConstraint = { id: "s", scope: ["x", "y", "z"], kind: "sumDiff", target: 6, label: "" };
    const D = { x: [1, 2, 3, 4], y: [1, 2, 3, 4], z: [1, 2, 3, 4] };
    expect(findSupport(c, D, "y", 2).tuple).toEqual([1, 2, 3]);
    expect(findSupport(c, D, "x", 4).tuple).toBeNull();
  });

  it("equals brute-force GAC on three of the lab's problems and 300 random n-ary problems (the magic square's 9-variable constraint is too big to enumerate)", () => {
    const all = [...(["hall3", "hall5", "kakuro"] as const).map(gacProblem), ...Array.from({ length: 300 }, (_, s) => randomNary(4000 + s))];
    let wipe = 0,
      pruned = 0;
    for (const csp of all) {
      const r = gac(csp);
      const naive = naiveGac(csp);
      expect(r.ok ? sorted(r.domains) : "wipeout").toBe(sorted(naive));
      if (!r.ok) wipe++;
      else if (sorted(r.domains) !== sorted(csp.domains)) pruned++;
      // every solution survives
      if (r.ok) for (const sol of solutions(csp)) for (const v of csp.variables) expect(r.domains[v]).toContain(sol[v]);
      else expect(solutions(csp)).toEqual([]);
    }
    expect([wipe > 20, pruned > 50]).toEqual([true, true]);
  });

  it("is at least as strong as arc consistency on the pairwise rewriting", () => {
    for (const csp of [...GAC_PROBLEMS.map(gacProblem), ...Array.from({ length: 100 }, (_, s) => randomNary(5000 + s))]) {
      const g = gac(csp);
      const p = gac(decompose(csp));
      if (!p.ok) expect(g.ok).toBe(false);
      if (g.ok) for (const v of csp.variables) for (const a of g.domains[v]) expect(p.domains[v]).toContain(a);
    }
    // the rewriting keeps the same solutions
    for (const k of ["hall3", "hall5", "kakuro"] as const) expect(naryCount(decompose(gacProblem(k)))).toBe(naryCount(gacProblem(k)));
  });

  it("solves both sudokus alone, keeping the givens", () => {
    for (const k of ["sudokuA", "sudokuB"] as const) {
      const csp = gacProblem(k);
      const r = gac(csp);
      expect(r.ok).toBe(true);
      expect(Object.values(r.domains).every((d) => d.length === 1)).toBe(true);
      const sol = Object.fromEntries(Object.entries(r.domains).map(([v, d]) => [v, d[0]]));
      for (const c of csp.constraints) expect(new Set(c.scope.map((v) => sol[v])).size).toBe(9);
      [...SUDOKU_GIVENS[k]].forEach((g, i) => g !== "." && expect(sol[`r${Math.floor(i / 9) + 1}c${(i % 9) + 1}`]).toBe(Number(g)));
    }
    expect([...SUDOKU_GIVENS.sudokuA].filter((g) => g !== ".").length).toBe(23);
    expect([...SUDOKU_GIVENS.sudokuB].filter((g) => g !== ".").length).toBe(24);
  });

  it("removes nothing from the magic square, though every solution has 5 in the centre", () => {
    const csp = gacProblem("magic");
    expect(sorted(gac(csp).domains)).toBe(sorted(csp.domains));
    const sols = solutions(csp);
    expect(sols).toHaveLength(8);
    expect(sols.every((s) => s.m5 === 5)).toBe(true);
  });

  it("finds the Hall sets in the five-variable example", () => {
    expect(gac(gacProblem("hall5")).domains).toEqual({ A: [1, 2, 3], B: [1, 2, 3], C: [1, 2, 3], D: [4], E: [5] });
    expect(sorted(gac(decompose(gacProblem("hall5"))).domains)).toBe(sorted(gacProblem("hall5").domains));
  });

  it("the recorded table is what the code computes", () => {
    expect(GAC_PROBLEMS.map((k) => {
      const r = gacRow(k);
      return [r.key, r.values, r.pairLeft, r.gacLeft, r.pairNodes, r.gacNodes, r.pairRevisions, r.gacRevisions, r.solutions];
    })).toEqual(GAC_RECORDED);
  }, 60000);
});
