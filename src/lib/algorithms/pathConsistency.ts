/**
 * Path consistency (PC-2) on binary CSPs.
 *
 * Every pair of variables gets a relation, the set of value pairs still allowed (a pair with no
 * constraint starts with every pair of domain values). A pair (a, b) of R_ij survives the revision
 * of R_ij through a third variable k only if some value c of X_k has (a, c) in R_ik and (c, b) in
 * R_kj. PC-2 keeps a queue of (pair, third variable) and, when a relation shrinks, queues every
 * revision that reads it. An empty relation proves that the problem has no solution.
 */
import { activeConstraints, australia, check, countSolutions, nQueens, runAC3, type CSP } from "./csp";

export interface PcRevision {
  /** the relation revised, X_i–X_j with i before j in the variable order */
  pair: [string, string];
  /** the third variable the revision goes through */
  via: string;
  /** value pairs removed from the relation by this revision */
  removed: [string, string][];
  /** pairs still allowed in the relation afterwards */
  left: number;
  /** revisions queued because this one removed something */
  queued: number;
  /** length of the queue after this revision */
  queue: number;
  /** relation checks made: one per (pair, value of the third variable) examined */
  checks: number;
}

export interface PcResult {
  variables: string[];
  /** allowed pairs per relation key "X|Y" (X before Y), in domain order */
  relations: Record<string, [string, string][]>;
  /** the relations before the first revision */
  initial: Record<string, [string, string][]>;
  revisions: PcRevision[];
  checks: number;
  /** the first relation found empty, or null */
  wipeout: [string, string] | null;
  /** the values of each variable that still appear in every relation it belongs to */
  domains: Record<string, string[]>;
}

export const pairKey = (x: string, y: string) => `${x}|${y}`;

/** Every relation of the CSP, including the universal ones between unconstrained pairs. */
export function initialRelations(csp: CSP): Record<string, [string, string][]> {
  const vs = csp.variables;
  const cs = activeConstraints(csp);
  const rel: Record<string, [string, string][]> = {};
  for (let i = 0; i < vs.length; i++)
    for (let j = i + 1; j < vs.length; j++) {
      const x = vs[i],
        y = vs[j];
      const between = cs.filter((c) => (c.scope[0] === x && c.scope[1] === y) || (c.scope[0] === y && c.scope[1] === x));
      const pairs: [string, string][] = [];
      for (const a of csp.domains[x]) for (const b of csp.domains[y]) if (between.every((c) => check(c, x, a, y, b))) pairs.push([a, b]);
      rel[pairKey(x, y)] = pairs;
    }
  return rel;
}

/** Run PC-2. Revisions are recorded in order; `cap` limits how many are kept for the explorer (the run itself always finishes). */
export function pathConsistency(csp: CSP, cap = Infinity): PcResult {
  const vs = csp.variables;
  const idx = new Map(vs.map((v, i) => [v, i]));
  const initial = initialRelations(csp);
  const sets = new Map<string, Set<string>>();
  for (const [k, ps] of Object.entries(initial)) sets.set(k, new Set(ps.map(([a, b]) => `${a}\u0000${b}`)));
  const has = (x: string, a: string, y: string, b: string) => (idx.get(x)! < idx.get(y)! ? sets.get(pairKey(x, y))!.has(`${a}\u0000${b}`) : sets.get(pairKey(y, x))!.has(`${b}\u0000${a}`));
  const queue: [number, number, number][] = [];
  const inQueue = new Set<string>();
  const push = (i: number, j: number, k: number) => {
    const [p, q] = i < j ? [i, j] : [j, i];
    const key = `${p},${q},${k}`;
    if (inQueue.has(key)) return false;
    inQueue.add(key);
    queue.push([p, q, k]);
    return true;
  };
  for (let i = 0; i < vs.length; i++) for (let j = i + 1; j < vs.length; j++) for (let k = 0; k < vs.length; k++) if (k !== i && k !== j) push(i, j, k);
  const revisions: PcRevision[] = [];
  let checks = 0;
  let wipeout: [string, string] | null = null;
  while (queue.length && !wipeout) {
    const [i, j, k] = queue.shift()!;
    inQueue.delete(`${i},${j},${k}`);
    const x = vs[i],
      y = vs[j],
      z = vs[k];
    const set = sets.get(pairKey(x, y))!;
    const removed: [string, string][] = [];
    let local = 0;
    for (const [a, b] of initial[pairKey(x, y)]) {
      if (!set.has(`${a}\u0000${b}`)) continue;
      let ok = false;
      for (const c of csp.domains[z]) {
        local++;
        if (has(x, a, z, c) && has(z, c, y, b)) {
          ok = true;
          break;
        }
      }
      if (!ok) removed.push([a, b]);
    }
    for (const [a, b] of removed) set.delete(`${a}\u0000${b}`);
    checks += local;
    let queued = 0;
    if (removed.length) {
      if (set.size === 0) wipeout = [x, y];
      else
        for (let l = 0; l < vs.length; l++) {
          if (l === i || l === j) continue;
          if (push(i, l, j)) queued++;
          if (push(j, l, i)) queued++;
        }
    }
    if (revisions.length < cap) revisions.push({ pair: [x, y], via: z, removed, left: set.size, queued, queue: queue.length, checks: local });
  }
  const relations: Record<string, [string, string][]> = {};
  for (const [k, ps] of Object.entries(initial)) relations[k] = ps.filter(([a, b]) => sets.get(k)!.has(`${a}\u0000${b}`));
  const domains: Record<string, string[]> = {};
  for (const x of vs)
    domains[x] = csp.domains[x].filter((a) =>
      vs.every((y) => y === x || (idx.get(x)! < idx.get(y)! ? relations[pairKey(x, y)].some(([p]) => p === a) : relations[pairKey(y, x)].some(([, q]) => q === a))),
    );
  if (wipeout) for (const x of vs) domains[x] = [];
  return { variables: vs, relations, initial, revisions, checks, wipeout, domains };
}

/* ---------------- Problems ---------------- */

const neqCsp = (vars: string[], colors: string[], edges: [string, string][]): CSP => ({
  variables: vars,
  domains: Object.fromEntries(vars.map((v) => [v, colors.slice()])),
  constraints: edges.map(([a, b]) => ({ id: `${a}-${b}`, scope: [a, b], relation: { kind: "neq" }, label: `${a} ≠ ${b}`, active: true })),
});

export const PC_PROBLEMS = {
  triangle: () => neqCsp(["X", "Y", "Z"], ["r", "g"], [["X", "Y"], ["Y", "Z"], ["X", "Z"]]),
  cycle5: () => neqCsp(["A", "B", "C", "D", "E"], ["r", "g"], [["A", "B"], ["B", "C"], ["C", "D"], ["D", "E"], ["A", "E"]]),
  chain: (): CSP => ({
    variables: ["X", "Y", "Z"],
    domains: { X: ["1", "2", "3", "4"], Y: ["1", "2", "3", "4"], Z: ["1", "2", "3", "4"] },
    constraints: [
      { id: "X-Y", scope: ["X", "Y"], relation: { kind: "lt" }, label: "X < Y", active: true },
      { id: "Y-Z", scope: ["Y", "Z"], relation: { kind: "lt" }, label: "Y < Z", active: true },
    ],
  }),
  k4: () => neqCsp(["A", "B", "C", "D"], ["r", "g", "b"], [["A", "B"], ["A", "C"], ["A", "D"], ["B", "C"], ["B", "D"], ["C", "D"]]),
  queens4: () => nQueens(4),
} as const;
export type PcProblem = keyof typeof PC_PROBLEMS;
export const PC_PROBLEM_KEYS = Object.keys(PC_PROBLEMS) as PcProblem[];

export interface PcCompareRow {
  key: string;
  /** values AC-3 removes, or -1 if it empties a domain */
  acRemoved: number;
  acWipeout: boolean;
  /** value pairs path consistency removes, over every relation */
  pcPairsRemoved: number;
  /** pairs allowed at the start over every relation */
  pcPairsStart: number;
  /** values that drop out of every relation */
  pcValuesRemoved: number;
  pcWipeout: boolean;
  revisions: number;
  checks: number;
  solutions: number;
}

export function compareRow(key: string, csp: CSP): PcCompareRow {
  const ac = runAC3(csp).at(-1)!.state;
  const before = csp.variables.reduce((s, v) => s + csp.domains[v].length, 0);
  const acWipeout = ac.status === "wipeout";
  const acRemoved = acWipeout ? -1 : before - csp.variables.reduce((s, v) => s + ac.domains[v].length, 0);
  const pc = pathConsistency(csp);
  const start = Object.values(pc.initial).reduce((s, r) => s + r.length, 0);
  const end = Object.values(pc.relations).reduce((s, r) => s + r.length, 0);
  return {
    key,
    acRemoved,
    acWipeout,
    pcPairsRemoved: start - end,
    pcPairsStart: start,
    pcValuesRemoved: pc.wipeout ? before : before - csp.variables.reduce((s, v) => s + pc.domains[v].length, 0),
    pcWipeout: !!pc.wipeout,
    revisions: pc.revisions.length,
    checks: pc.checks,
    solutions: countSolutions(csp).count,
  };
}

/** The comparison table: the explorer's problems plus two larger ones. */
export const PC_TABLE_KEYS = ["triangle", "cycle5", "chain", "k4", "queens4", "australia", "queens5"] as const;
export type PcTableKey = (typeof PC_TABLE_KEYS)[number];

export function pcProblem(key: PcTableKey): CSP {
  if (key === "australia") return australia();
  if (key === "queens5") return nQueens(5);
  return PC_PROBLEMS[key]();
}

export function pcCompareTable(): PcCompareRow[] {
  return PC_TABLE_KEYS.map((k) => compareRow(k, pcProblem(k)));
}
