/**
 * Nogood recording (learning) during backtracking, after Dechter, "Enhancement schemes for constraint processing:
 * backjumping, learning, and cutset decomposition" (Artificial Intelligence 1990).
 *
 * The search is chronological backtracking with forward checking and the dom/deg variable order. It keeps, for every
 * value forward checking removes, the assigned variable that removed it. That gives each failure a conflict set: the
 * earlier variables whose assignments together caused it.
 *
 *   - Assigning x = v empties the domain of u: every value of u was removed by some assigned variable, and the set of
 *     those variables is the reason (it contains x).
 *   - x = v breaks a stored nogood: the nogood's other variables are the reason.
 *   - All values of x fail (a dead end at x): x's conflict set is the union of the reasons for each value, without x,
 *     plus the variables that removed x's other values before x was chosen. The assignments of those variables cannot
 *     be extended to x in any way, so together they form a nogood, which is recorded when it has at most `limit`
 *     variables (Dechter's i-th order learning: only nogoods of size at most i are kept).
 *
 * A stored nogood is checked like a constraint whenever one of its values is assigned. Backtracking stays
 * chronological, so a nogood that does not mention the variable just undone prunes the same dead end at once when the
 * search returns to it, instead of exploring it again; that is where learning saves nodes. Learning the empty nogood
 * (a dead end whose conflict set is empty) ends the search: no assignment extends to that variable. Each check of one stored
 * value against the current assignment counts as a nogood check; nogoods are indexed by their values.
 */
import { neighbours, pickVariable, wdegInstance, WDEG_SEEDS } from "./wdeg";
import type { BinaryCsp } from "./breakout";

export interface NogoodResult {
  nodes: number;
  /** constraint checks made by forward checking */
  checks: number;
  /** stored values compared with the current assignment while checking nogoods */
  ngChecks: number;
  /** nogoods stored at the end, and how many times a stored nogood rejected a value */
  stored: number;
  prunes: number;
  solution: number[] | null;
  finished: boolean;
  /** true when the search ended by learning the empty nogood */
  emptyStop: boolean;
  /** when recording: the nogoods learned, in order, as variable/value pairs, with the node at which each was learned */
  learned?: { at: number; vars: number[]; vals: number[] }[];
}

/**
 * `limit`: the largest nogood stored (0 stores none). `stopOnEmpty`: end the search when a dead end has an empty
 * conflict set (learning the empty nogood, which needs no memory). Plain forward checking is limit 0 without it.
 * `order`: a fixed variable order instead of dom/deg.
 */
export function nogoodSearch(csp: BinaryCsp, limit: number, budget: number, record = false, stopOnEmpty = limit > 0, order?: number[]): NogoodResult {
  const nb = neighbours(csp);
  const weights = Array(csp.pairs.length).fill(1);
  const assigned = Array(csp.n).fill(-1);
  /** removedBy[u * size + y]: the assigned variable whose forward checking removed value y of u, or −1 */
  const removedBy = new Int32Array(csp.n * csp.size).fill(-1);
  const index = new Map<number, number[]>(); // literal x * size + v → nogood ids
  const nogoods: { vars: number[]; vals: number[] }[] = [];
  const keys = new Set<string>();
  const learned: NonNullable<NogoodResult["learned"]> = [];
  let nodes = 0;
  let checks = 0;
  let ngChecks = 0;
  let prunes = 0;
  let out = false;

  let refuted = false;
  const learn = (conflict: Set<number>) => {
    // the empty nogood: no assignment at all extends to this variable, so the problem has no solution
    if (!conflict.size && stopOnEmpty) refuted = true;
    if (limit <= 0 || conflict.size > limit) return;
    const vars = [...conflict].sort((a, b) => a - b);
    const vals = vars.map((c) => assigned[c]);
    const key = vars.map((c, i) => `${c}=${vals[i]}`).join(",");
    if (keys.has(key)) return;
    keys.add(key);
    const id = nogoods.length;
    nogoods.push({ vars, vals });
    vars.forEach((c, i) => {
      const lit = c * csp.size + vals[i];
      const list = index.get(lit);
      if (list) list.push(id);
      else index.set(lit, [id]);
    });
    if (record) learned.push({ at: nodes, vars, vals });
  };

  /** the other variables of a stored nogood that x = v would complete, or null */
  const broken = (x: number, v: number): number[] | null => {
    for (const id of index.get(x * csp.size + v) ?? []) {
      const g = nogoods[id];
      let all = true;
      for (let i = 0; i < g.vars.length; i++) {
        if (g.vars[i] === x) continue;
        ngChecks++;
        if (assigned[g.vars[i]] !== g.vals[i]) {
          all = false;
          break;
        }
      }
      if (all) return g.vars.filter((c) => c !== x);
    }
    return null;
  };

  const go = (dom: number[][], depth: number): Set<number> | null => {
    if (depth === csp.n) return null;
    const x = order ? order.find((v) => assigned[v] < 0)! : pickVariable("domdeg", dom, assigned, nb, weights);
    const conflict = new Set<number>();
    for (let y = 0; y < csp.size; y++) {
      const r = removedBy[x * csp.size + y];
      if (r >= 0) conflict.add(r);
    }
    for (const v of dom[x]) {
      if (nodes >= budget) {
        out = true;
        return conflict;
      }
      nodes++;
      const reason = broken(x, v);
      if (reason) {
        prunes++;
        reason.forEach((c) => conflict.add(c));
        continue;
      }
      assigned[x] = v;
      const next = dom.slice();
      next[x] = [v];
      const undo: number[] = [];
      let wiped = -1;
      for (const e of nb[x]) {
        if (assigned[e.u] >= 0) continue;
        const kept: number[] = [];
        for (const y of dom[e.u]) {
          checks++;
          if (e.first ? !csp.violated(e.c, v, y) : !csp.violated(e.c, y, v)) kept.push(y);
          else {
            removedBy[e.u * csp.size + y] = x;
            undo.push(e.u * csp.size + y);
          }
        }
        next[e.u] = kept;
        if (!kept.length) {
          wiped = e.u;
          break;
        }
      }
      let child: Set<number> | null = new Set<number>();
      if (wiped >= 0) {
        for (let y = 0; y < csp.size; y++) {
          const r = removedBy[wiped * csp.size + y];
          if (r >= 0 && r !== x) conflict.add(r);
        }
      } else {
        child = go(next, depth + 1);
        if (child === null) return null;
        child.forEach((c) => {
          if (c !== x) conflict.add(c);
        });
      }
      for (const k of undo) removedBy[k] = -1;
      assigned[x] = -1;
      if (out || refuted) return conflict;
    }
    // a dead end at x: the assignments in the conflict set cannot be extended to x
    learn(conflict);
    return conflict;
  };

  const dom0 = Array.from({ length: csp.n }, () => Array.from({ length: csp.size }, (_, d) => d));
  const res = go(dom0, 0);
  const found = res === null;
  return {
    nodes,
    checks,
    ngChecks,
    stored: nogoods.length,
    prunes,
    emptyStop: refuted,
    solution: found ? assigned.slice() : null,
    finished: found || !out,
    ...(record ? { learned } : {}),
  };
}

export const NG_PROBLEMS = ["random", "core", "pigeon"];
export const NG_BUDGET = 100000;
/** plain forward checking, conflict sets that stop at an empty one, then stored nogoods up to each size */
export const NG_CONFIGS: { key: string; limit: number; stopOnEmpty: boolean }[] = [
  { key: "fc", limit: 0, stopOnEmpty: false },
  { key: "empty", limit: 0, stopOnEmpty: true },
  ...[1, 2, 3, 4, 8].map((k) => ({ key: `size${k}`, limit: k, stopOnEmpty: true })),
  { key: "all", limit: Infinity, stopOnEmpty: true },
];

export interface NogoodRow {
  problem: string;
  config: string;
  seeds: number;
  finished: number;
  /** medians; unfinished runs count as the budget in nodes and with their counts so far otherwise */
  nodes: number;
  checks: number;
  ngChecks: number;
  stored: number;
  prunes: number;
  /** median of constraint checks plus nogood checks */
  total: number;
}

export function nogoodRows(seeds = WDEG_SEEDS, budget = NG_BUDGET): NogoodRow[] {
  const med = (a: number[]) => a.sort((x, y) => x - y)[Math.floor((a.length - 1) / 2)];
  const rows: NogoodRow[] = [];
  for (const problem of NG_PROBLEMS) {
    const insts = Array.from({ length: seeds }, (_, s) => wdegInstance(problem, s));
    for (const c of NG_CONFIGS) {
      const res = insts.map((inst) => nogoodSearch(inst.csp, c.limit, budget, false, c.stopOnEmpty));
      rows.push({
        problem,
        config: c.key,
        seeds,
        finished: res.filter((r) => r.finished).length,
        nodes: med(res.map((r) => (r.finished ? r.nodes : budget))),
        checks: med(res.map((r) => r.checks)),
        ngChecks: med(res.map((r) => r.ngChecks)),
        stored: med(res.map((r) => r.stored)),
        prunes: med(res.map((r) => r.prunes)),
        total: med(res.map((r) => r.checks + r.ngChecks)),
      });
    }
  }
  return rows;
}
