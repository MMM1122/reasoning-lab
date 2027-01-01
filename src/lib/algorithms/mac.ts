/**
 * How much to propagate after each assignment: no look-ahead, forward checking, or maintaining arc consistency (MAC),
 * after Sabin and Freuder, "Contradicting conventional wisdom in constraint satisfaction" (PPCP 1994).
 *
 *   none  check the new value only against variables already assigned; future domains are never narrowed;
 *   fc    forward checking: remove from each unassigned neighbour's domain the values the new value forbids;
 *   mac   forward checking, then arc consistency over all the unassigned variables: whenever a domain shrinks, every
 *         unassigned neighbour of that variable drops the values left with no support in it, and so on until nothing
 *         changes (AC-3 with a queue of variables whose domain shrank).
 *
 * The search is chronological backtracking with values in increasing order and a dynamic variable order (dom/deg or
 * dom/wdeg, from wdeg.ts). A dead end is a violated constraint (none) or an emptied domain (fc, mac); either adds 1 to
 * the weight of the constraint responsible. Constraint checks count every test of one pair of values against one
 * constraint, the usual measure of propagation work: stronger propagation can save nodes and still cost more checks.
 */
import { neighbours, pickVariable, wdegInstance, WDEG_SEEDS, type WdegHeuristic } from "./wdeg";
import type { BinaryCsp } from "./breakout";

export type Lookahead = "none" | "fc" | "mac";
export const LOOKAHEADS: Lookahead[] = ["none", "fc", "mac"];

export interface MacResult {
  nodes: number;
  checks: number;
  wipeouts: number;
  solution: number[] | null;
  finished: boolean;
  weights: number[];
  /** when recording: the assignment and domains when the budget ran out, and the variable chosen then (or −1) */
  assignment?: number[];
  domains?: number[][];
  next?: number;
}

type Nb = ReturnType<typeof neighbours>[number][number];

/** Counts checks through a shared counter. */
class Checker {
  checks = 0;
  constructor(private csp: BinaryCsp) {}
  /** true when value a of the variable owning the edge and value b of e.u are compatible */
  ok(e: Nb, a: number, b: number): boolean {
    this.checks++;
    return e.first ? !this.csp.violated(e.c, a, b) : !this.csp.violated(e.c, b, a);
  }
}

/**
 * Arc consistency over the unassigned variables, starting from the variables in `changed`. Narrows `dom` in place
 * (entries are replaced, never mutated) and returns the constraint that emptied a domain, or −1.
 */
export function propagateArcs(nb: Nb[][], dom: number[][], assigned: number[], changed: number[], ck: Checker): number {
  const queue = changed.slice();
  const inQueue = new Set(queue);
  while (queue.length) {
    const u = queue.shift()!;
    inQueue.delete(u);
    for (const e of nb[u]) {
      const w = e.u;
      if (assigned[w] >= 0) continue;
      // the reverse edge, from w's side
      const back: Nb = { u, c: e.c, first: !e.first };
      const kept = dom[w].filter((y) => dom[u].some((z) => ck.ok(back, y, z)));
      if (kept.length === dom[w].length) continue;
      dom[w] = kept;
      if (!kept.length) return e.c;
      if (!inQueue.has(w)) {
        queue.push(w);
        inQueue.add(w);
      }
    }
  }
  return -1;
}

export function macSearch(csp: BinaryCsp, look: Lookahead, h: WdegHeuristic, budget: number, record = false): MacResult {
  const nb = neighbours(csp);
  const ck = new Checker(csp);
  const weights = Array(csp.pairs.length).fill(1);
  const assigned = Array(csp.n).fill(-1);
  let nodes = 0;
  let wipeouts = 0;
  let out = false;
  let stop: { dom: number[][]; assigned: number[]; x: number } | null = null;
  const go = (dom: number[][], depth: number): boolean => {
    if (depth === csp.n) return true;
    const x = pickVariable(h, dom, assigned, nb, weights);
    for (const v of dom[x]) {
      if (nodes >= budget) {
        out = true;
        if (record && !stop) stop = { dom: dom.map((d) => d.slice()), assigned: assigned.slice(), x };
        return false;
      }
      nodes++;
      const next = dom.slice();
      next[x] = [v];
      let bad = -1;
      if (look === "none") {
        for (const e of nb[x]) if (assigned[e.u] >= 0 && !ck.ok(e, v, assigned[e.u])) {
          bad = e.c;
          break;
        }
        assigned[x] = v;
      } else {
        assigned[x] = v;
        const changed: number[] = [];
        for (const e of nb[x]) {
          if (assigned[e.u] >= 0) continue;
          const kept = dom[e.u].filter((y) => ck.ok(e, v, y));
          if (kept.length === dom[e.u].length) continue;
          next[e.u] = kept;
          if (!kept.length) {
            bad = e.c;
            break;
          }
          changed.push(e.u);
        }
        if (bad < 0 && look === "mac") bad = propagateArcs(nb, next, assigned, changed, ck);
      }
      if (bad >= 0) {
        weights[bad]++;
        wipeouts++;
      } else if (go(next, depth + 1)) return true;
      assigned[x] = -1;
      if (out) return false;
    }
    return false;
  };
  const dom0 = Array.from({ length: csp.n }, () => Array.from({ length: csp.size }, (_, d) => d));
  // MAC starts from an arc-consistent problem
  const rootBad = look === "mac" ? propagateArcs(nb, dom0, assigned, Array.from({ length: csp.n }, (_, x) => x), ck) : -1;
  const found = rootBad < 0 && go(dom0, 0);
  const res: MacResult = { nodes, checks: ck.checks, wipeouts, solution: found ? assigned.slice() : null, finished: found || !out, weights };
  if (record) {
    const s = stop as { dom: number[][]; assigned: number[]; x: number } | null;
    res.assignment = s ? s.assigned : assigned.slice();
    res.domains = s ? s.dom : dom0;
    res.next = s ? s.x : -1;
  }
  return res;
}

/**
 * The future domains a partial assignment leaves under forward checking and under arc consistency: forward checking
 * narrows only the assigned variables' neighbours, arc consistency then makes every arc between unassigned variables
 * consistent. Returns null domains when a
 * domain empties.
 */
export function lookaheadDomains(csp: BinaryCsp, assignment: number[]): { fc: number[][] | null; mac: number[][] | null; fcChecks: number; macChecks: number } {
  const nb = neighbours(csp);
  const ck = new Checker(csp);
  const dom: number[][] = Array.from({ length: csp.n }, (_, x) => (assignment[x] >= 0 ? [assignment[x]] : Array.from({ length: csp.size }, (_, d) => d)));
  for (let x = 0; x < csp.n; x++) {
    if (assignment[x] < 0) continue;
    for (const e of nb[x]) {
      if (assignment[e.u] >= 0) continue;
      const kept = dom[e.u].filter((y) => ck.ok(e, assignment[x], y));
      if (kept.length < dom[e.u].length) dom[e.u] = kept;
    }
  }
  const fcChecks = ck.checks;
  if (dom.some((d) => !d.length)) return { fc: null, mac: null, fcChecks, macChecks: fcChecks };
  const fc = dom.map((d) => d.slice());
  const mac = dom.map((d) => d.slice());
  // arc consistency over the whole problem, as MAC maintains it
  const bad = propagateArcs(nb, mac, assignment, Array.from({ length: csp.n }, (_, x) => x), ck);
  return { fc, mac: bad >= 0 ? null : mac, fcChecks, macChecks: ck.checks };
}

export { Checker };

export const MAC_PROBLEMS = ["random", "core", "pigeon", "queens30", "queens60"];
export const MAC_BUDGET = 100000;
/** the look-ahead and ordering pairs in the table */
export const MAC_CONFIGS: { look: Lookahead; heuristic: WdegHeuristic }[] = [
  { look: "none", heuristic: "domwdeg" },
  { look: "fc", heuristic: "domdeg" },
  { look: "fc", heuristic: "domwdeg" },
  { look: "mac", heuristic: "domdeg" },
  { look: "mac", heuristic: "domwdeg" },
];

export interface MacRow {
  problem: string;
  look: Lookahead;
  heuristic: WdegHeuristic;
  seeds: number;
  finished: number;
  /** median nodes, unfinished runs counted as the budget */
  nodes: number;
  /** median constraint checks, unfinished runs counted with the checks made before the budget ran out */
  checks: number;
}

export function macRows(seeds = WDEG_SEEDS, budget = MAC_BUDGET): MacRow[] {
  const rows: MacRow[] = [];
  const med = (a: number[]) => a.sort((x, y) => x - y)[Math.floor((a.length - 1) / 2)];
  for (const problem of MAC_PROBLEMS) {
    const runs = problem.startsWith("queens") ? 1 : seeds;
    const insts = Array.from({ length: runs }, (_, s) => wdegInstance(problem, s));
    for (const { look, heuristic } of MAC_CONFIGS) {
      const res = insts.map((inst) => macSearch(inst.csp, look, heuristic, budget));
      rows.push({
        problem,
        look,
        heuristic,
        seeds: runs,
        finished: res.filter((r) => r.finished).length,
        nodes: med(res.map((r) => (r.finished ? r.nodes : budget))),
        checks: med(res.map((r) => r.checks)),
      });
    }
  }
  return rows;
}
