/**
 * Generalised arc consistency (GAC) for constraints on any number of variables. A value a of X is supported by a
 * constraint C when some assignment of C's other variables, each from its current domain, satisfies C together with
 * X = a. GAC removes every unsupported value; when D(X) shrinks, every other variable of every other constraint on X
 * is revised again (the n-ary form of AC-3). Supports are found by depth-first search over the other variables, cut
 * off as soon as a partial assignment cannot be completed; the search nodes are the cost.
 */
export type NaryKind = "alldiff" | "sum" | "sumDiff";

export interface NaryConstraint {
  id: string;
  scope: string[];
  kind: NaryKind;
  /** the required total for "sum" and "sumDiff" */
  target?: number;
  label: string;
}

export interface NaryCsp {
  variables: string[];
  domains: Record<string, number[]>;
  constraints: NaryConstraint[];
}

export type NDomains = Record<string, number[]>;

/** Can the partial tuple (the first k values, in scope order) still be completed from the remaining domains? */
function partialOk(c: NaryConstraint, vals: number[], rest: number[][]): boolean {
  if (c.kind !== "sum" && new Set(vals).size !== vals.length) return false;
  if (c.kind === "alldiff") return true;
  const s = vals.reduce((t, v) => t + v, 0);
  let lo = s,
    hi = s;
  for (const d of rest) {
    lo += Math.min(...d);
    hi += Math.max(...d);
  }
  return lo <= c.target! && c.target! <= hi;
}

function satisfied(c: NaryConstraint, vals: number[]): boolean {
  if (c.kind !== "sum" && new Set(vals).size !== vals.length) return false;
  return c.kind === "alldiff" || vals.reduce((t, v) => t + v, 0) === c.target;
}

/** A supporting tuple for X = a in constraint c (values in scope order), or null; nodes counts the search. */
export function findSupport(c: NaryConstraint, D: NDomains, x: string, a: number): { tuple: number[] | null; nodes: number } {
  const order = [x, ...c.scope.filter((v) => v !== x)];
  const doms = order.map((v, i) => (i === 0 ? [a] : D[v]));
  let nodes = 0;
  const vals: number[] = [];
  const dfs = (i: number): boolean => {
    if (i === order.length) return satisfied(c, vals);
    for (const v of doms[i]) {
      nodes++;
      vals.push(v);
      if (partialOk(c, vals, doms.slice(i + 1)) && dfs(i + 1)) return true;
      vals.pop();
    }
    return false;
  };
  const found = dfs(0);
  if (!found) return { tuple: null, nodes };
  const byVar = Object.fromEntries(order.map((v, i) => [v, vals[i]]));
  return { tuple: c.scope.map((v) => byVar[v]), nodes };
}

export interface GacRevision {
  x: string;
  c: string;
  /** support tuple for each value of x that was checked (null = removed) */
  supports: { a: number; tuple: number[] | null }[];
  removed: number[];
  nodes: number;
  queued: number;
}

export interface GacResult {
  domains: NDomains;
  ok: boolean;
  revisions: GacRevision[];
  nodes: number;
}

export function gac(csp: NaryCsp, start: NDomains = csp.domains): GacResult {
  const D: NDomains = Object.fromEntries(Object.entries(start).map(([k, v]) => [k, v.slice()]));
  const byId = Object.fromEntries(csp.constraints.map((c) => [c.id, c]));
  const q: [string, string][] = [];
  const inQ = new Set<string>();
  const push = (x: string, c: string) => {
    const k = `${x}|${c}`;
    if (inQ.has(k)) return false;
    inQ.add(k);
    q.push([x, c]);
    return true;
  };
  for (const c of csp.constraints) for (const x of c.scope) push(x, c.id);
  const revisions: GacRevision[] = [];
  let nodes = 0;
  while (q.length) {
    const [x, cid] = q.shift()!;
    inQ.delete(`${x}|${cid}`);
    const c = byId[cid];
    const supports: GacRevision["supports"] = [];
    let n = 0;
    for (const a of D[x]) {
      const r = findSupport(c, D, x, a);
      n += r.nodes;
      supports.push({ a, tuple: r.tuple });
    }
    nodes += n;
    const removed = supports.filter((s) => !s.tuple).map((s) => s.a);
    let queued = 0;
    if (removed.length) {
      D[x] = D[x].filter((a) => !removed.includes(a));
      if (D[x].length)
        for (const c2 of csp.constraints) if (c2.id !== cid && c2.scope.includes(x)) for (const y of c2.scope) if (y !== x && push(y, c2.id)) queued++;
    }
    revisions.push({ x, c: cid, supports, removed, nodes: n, queued });
    if (!D[x].length) return { domains: D, ok: false, revisions, nodes };
  }
  return { domains: D, ok: true, revisions, nodes };
}

/** Replace every all-different constraint by pairwise ≠, and every sum of distinct values by the sum plus pairwise ≠. */
export function decompose(csp: NaryCsp): NaryCsp {
  const out: NaryConstraint[] = [];
  const seen = new Set<string>();
  for (const c of csp.constraints) {
    if (c.kind === "sum") out.push(c);
    if (c.kind === "sumDiff") out.push({ ...c, id: `${c.id}+`, kind: "sum", label: `${c.scope.join(" + ")} = ${c.target}` });
    if (c.kind === "alldiff" || c.kind === "sumDiff")
      for (let i = 0; i < c.scope.length; i++)
        for (let j = i + 1; j < c.scope.length; j++) {
          const [a, b] = [c.scope[i], c.scope[j]].sort();
          if (seen.has(`${a}|${b}`)) continue;
          seen.add(`${a}|${b}`);
          out.push({ id: `${a}≠${b}`, scope: [a, b], kind: "alldiff", label: `${a} ≠ ${b}` });
        }
  }
  return { ...csp, constraints: out };
}

/** Brute-force solutions (for checking), capped. */
export function naryCount(csp: NaryCsp, D: NDomains = csp.domains, cap = 100000): number {
  let count = 0;
  const asg: Record<string, number> = {};
  const vars = csp.variables;
  const ok = () => csp.constraints.every((c) => c.scope.some((v) => !(v in asg)) || satisfied(c, c.scope.map((v) => asg[v])));
  const dfs = (i: number) => {
    if (count >= cap) return;
    if (i === vars.length) {
      count++;
      return;
    }
    for (const v of D[vars[i]]) {
      asg[vars[i]] = v;
      if (ok()) dfs(i + 1);
      delete asg[vars[i]];
    }
  };
  dfs(0);
  return count;
}

/* ---------------- Problems ---------------- */

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

export type GacProblemKey = "hall3" | "hall5" | "kakuro" | "magic" | "sudokuA" | "sudokuB";

/** Two 9 × 9 puzzles made for this lab from seeded random grids, with givens removed while GAC alone still solves them. */
export const SUDOKU_GIVENS: Record<"sudokuA" | "sudokuB", string> = {
  sudokuA: "8..1.39...27.....6...4........75..32...........9.2...16.5......1...9.8.5.....82..",
  sudokuB: "..2.8....6..7...81.79....6.3....6.9.2.5.9......6..34.2...4...........6.4.8...2...",
};

function sudokuCsp(n: number, givens: string): NaryCsp {
  const b = Math.round(Math.sqrt(n));
  const cell = (r: number, c: number) => `r${r + 1}c${c + 1}`;
  const variables = range(0, n * n - 1).map((i) => cell(Math.floor(i / n), i % n));
  const domains: NDomains = {};
  variables.forEach((v, i) => {
    const g = givens[i];
    domains[v] = g && g !== "." ? [Number(g)] : range(1, n);
  });
  const constraints: NaryConstraint[] = [];
  for (let r = 0; r < n; r++) constraints.push({ id: `row${r + 1}`, scope: range(0, n - 1).map((c) => cell(r, c)), kind: "alldiff", label: `row ${r + 1} all different` });
  for (let c = 0; c < n; c++) constraints.push({ id: `col${c + 1}`, scope: range(0, n - 1).map((r) => cell(r, c)), kind: "alldiff", label: `column ${c + 1} all different` });
  for (let br = 0; br < b; br++)
    for (let bc = 0; bc < b; bc++) {
      const scope: string[] = [];
      for (let r = 0; r < b; r++) for (let c = 0; c < b; c++) scope.push(cell(br * b + r, bc * b + c));
      constraints.push({ id: `box${br * b + bc + 1}`, scope, kind: "alldiff", label: `box ${br * b + bc + 1} all different` });
    }
  return { variables, domains, constraints };
}

export function gacProblem(k: GacProblemKey): NaryCsp {
  switch (k) {
    case "hall3":
      return { variables: ["X", "Y", "Z"], domains: { X: [1, 2], Y: [1, 2], Z: [1, 2, 3] }, constraints: [{ id: "diff", scope: ["X", "Y", "Z"], kind: "alldiff", label: "X, Y, Z all different" }] };
    case "hall5":
      return {
        variables: ["A", "B", "C", "D", "E"],
        domains: { A: [1, 2, 3], B: [1, 2, 3], C: [1, 2, 3], D: [1, 2, 3, 4], E: [2, 3, 4, 5] },
        constraints: [{ id: "diff", scope: ["A", "B", "C", "D", "E"], kind: "alldiff", label: "A, B, C, D, E all different" }],
      };
    case "kakuro": {
      // a 2 × 3 block of white cells; each run's cells are different digits 1–9 adding to its clue
      const v = ["a", "b", "c", "d", "e", "f"];
      return {
        variables: v,
        domains: Object.fromEntries(v.map((x) => [x, range(1, 9)])),
        constraints: [
          { id: "row1", scope: ["a", "b", "c"], kind: "sumDiff", target: 6, label: "a + b + c = 6, all different" },
          { id: "row2", scope: ["d", "e", "f"], kind: "sumDiff", target: 24, label: "d + e + f = 24, all different" },
          { id: "col1", scope: ["a", "d"], kind: "sumDiff", target: 10, label: "a + d = 10, different" },
          { id: "col2", scope: ["b", "e"], kind: "sumDiff", target: 10, label: "b + e = 10, different" },
          { id: "col3", scope: ["c", "f"], kind: "sumDiff", target: 10, label: "c + f = 10, different" },
        ],
      };
    }
    case "sudokuA":
    case "sudokuB":
      return sudokuCsp(9, SUDOKU_GIVENS[k]);
    case "magic": {
      const v = range(1, 9).map((i) => `m${i}`);
      const lines = [
        [1, 2, 3],
        [4, 5, 6],
        [7, 8, 9],
        [1, 4, 7],
        [2, 5, 8],
        [3, 6, 9],
        [1, 5, 9],
        [3, 5, 7],
      ];
      return {
        variables: v,
        domains: Object.fromEntries(v.map((x) => [x, range(1, 9)])),
        constraints: [
          { id: "diff", scope: v, kind: "alldiff", label: "all nine different" },
          ...lines.map((l, i) => ({ id: `line${i + 1}`, scope: l.map((j) => `m${j}`), kind: "sum" as const, target: 15, label: `${l.map((j) => `m${j}`).join(" + ")} = 15` })),
        ],
      };
    }
  }
}

export const GAC_EXPLORE: GacProblemKey[] = ["hall3", "hall5", "kakuro", "magic"];
export const GAC_PROBLEMS: GacProblemKey[] = ["hall3", "hall5", "kakuro", "magic", "sudokuA", "sudokuB"];

export interface GacRow {
  key: GacProblemKey;
  values: number;
  gacLeft: number;
  pairLeft: number;
  gacNodes: number;
  pairNodes: number;
  gacRevisions: number;
  pairRevisions: number;
  solutions: number;
}

const total = (d: NDomains) => Object.values(d).reduce((t, x) => t + x.length, 0);

export function gacRow(key: GacProblemKey): GacRow {
  const csp = gacProblem(key);
  const g = gac(csp);
  const p = gac(decompose(csp));
  return {
    key,
    values: total(csp.domains),
    gacLeft: g.ok ? total(g.domains) : 0,
    pairLeft: p.ok ? total(p.domains) : 0,
    gacNodes: g.nodes,
    pairNodes: p.nodes,
    gacRevisions: g.revisions.length,
    pairRevisions: p.revisions.length,
    solutions: naryCount(csp, g.domains, 1000),
  };
}
